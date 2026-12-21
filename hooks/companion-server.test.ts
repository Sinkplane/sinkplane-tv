import {
  ask,
  type CompanionHarness,
  flush,
  ID_KEY,
  listening,
  loadCompanion,
  mockCryptoModule,
  mockNetwork,
  mockSecureStoreModule,
  mockSecureStoreState,
  mockUuidState,
  STATUS_LINE,
} from '@/__tests__/unit/doubles/companion-harness';

jest.mock('react-native-tcp-socket', () => mockNetwork().mockCompanionTcpModule());
jest.mock('react-native-zeroconf', () => mockNetwork().mockCompanionZeroconfModule());
jest.mock('expo-secure-store', () => mockSecureStoreModule());
jest.mock('expo-crypto', () => mockCryptoModule());
jest.mock('expo-device', () => ({ deviceName: 'Den TV' }));

const PLAY_LINE = '{"v":1,"type":"play","postId":"abc"}\n';

let h: CompanionHarness;

beforeEach(() => {
  h = loadCompanion();
});

afterEach(() => {
  h.consoleError.mockRestore();
});

describe('startCompanionServer', () => {
  it('listens on the companion port and advertises the TV', async () => {
    const stop = h.companion.startCompanionServer();
    await flush();

    expect(listening(h.network).port).toBe(52817);
    expect(listening(h.network).host).toBe('0.0.0.0');
    expect(h.network.mockZeroconfState.published).toEqual([
      {
        type: 'sinkplane',
        protocol: 'tcp',
        domain: 'local.',
        name: 'Den TV',
        port: 52817,
        txt: { v: '1', id: 'uuid-1' },
      },
    ]);
    expect(mockSecureStoreState.items.get(ID_KEY)).toBe('uuid-1');
    stop();
  });

  it('keeps the stored id', async () => {
    mockSecureStoreState.items.set(ID_KEY, 'kept-id');
    const stop = h.companion.startCompanionServer();
    await flush();

    expect(h.network.mockZeroconfState.published[0]?.txt).toEqual({ v: '1', id: 'kept-id' });
    expect(mockUuidState.count).toBe(0);
    stop();
  });

  it('replaces an empty stored id', async () => {
    mockSecureStoreState.items.set(ID_KEY, '');
    const stop = h.companion.startCompanionServer();
    await flush();

    expect(h.network.mockZeroconfState.published[0]?.txt).toEqual({ v: '1', id: 'uuid-1' });
    stop();
  });

  it('advertises a fresh id when the id cannot be stored', async () => {
    mockSecureStoreState.failing = true;
    const stop = h.companion.startCompanionServer();
    await flush();

    expect(h.network.mockZeroconfState.published[0]?.txt).toEqual({ v: '1', id: 'uuid-1' });
    expect(h.consoleError).toHaveBeenCalledWith(
      '[Companion] Could not keep the TV id:',
      new Error('keychain locked'),
    );
    stop();
  });

  it('falls back to a free port when the companion port is taken', async () => {
    h.network.mockTcpState.busyPorts.add(52817);
    const stop = h.companion.startCompanionServer();
    await flush();

    expect(listening(h.network).port).toBe(49152);
    expect(h.network.mockZeroconfState.published[0]?.port).toBe(49152);
    stop();
  });

  it('logs and advertises nothing when the server has no address', async () => {
    h.network.mockTcpState.addressless = true;
    const stop = h.companion.startCompanionServer();
    await flush();

    expect(h.network.mockZeroconfState.published).toEqual([]);
    expect(h.consoleError).toHaveBeenCalledWith(
      '[Companion] Could not start:',
      new Error('The companion server has no address'),
    );
    stop();
  });

  it('logs a failed advertisement, and Bonjour and server errors', async () => {
    const failure = new Error('NSNetServicesErrorCode -72000');
    h.network.mockZeroconfState.publishError = failure;
    const stop = h.companion.startCompanionServer();
    await flush();

    expect(h.consoleError).toHaveBeenCalledWith('[Companion] Could not start:', failure);
    h.network.mockZeroconfState.instances[0]?.emit('error', failure);
    expect(h.consoleError).toHaveBeenCalledWith('[Companion] Bonjour error:', failure);
    listening(h.network).emit('error', failure);
    expect(h.consoleError).toHaveBeenCalledWith('[Companion] Server error:', failure);
    stop();
  });
});

describe('status and play', () => {
  it('reports the published name, the session and the code on screen', async () => {
    h.network.mockZeroconfState.publishedName = 'Den TV (2)';
    const stop = h.companion.startCompanionServer();
    await flush();
    const hideCode = h.companion.showCompanionSignInCode({
      userCode: 'MKCB-YRWE',
      expiresAt: Date.now() + 60_500,
    });
    const status = (signedIn: boolean, signIn: unknown): unknown[] => [
      { v: 1, type: 'status', name: 'Den TV (2)', signedIn, signIn, features: ['queue'] },
    ];

    expect(ask(h.network, STATUS_LINE).replies()).toEqual(
      status(false, { userCode: 'MKCB-YRWE', expiresInSeconds: 60 }),
    );
    hideCode();
    expect(ask(h.network, STATUS_LINE).replies()).toEqual(status(false, null));

    const signOut = h.companion.reportCompanionSession(true);
    expect(ask(h.network, STATUS_LINE).replies()).toEqual(status(true, null));
    signOut();
    expect(ask(h.network, STATUS_LINE).replies()).toEqual(status(false, null));
    stop();
  });

  it('hands a play to every listener while signed in, after replying', async () => {
    const stop = h.companion.startCompanionServer();
    await flush();
    const played: string[] = [];
    const lastSocketEnded = (): string =>
      String(h.network.mockTcpState.sockets.at(-1)?.ended ?? 'none');
    const removeKept = h.companion.onCompanionPlay((postId) => {
      played.push(`kept:${postId}:${lastSocketEnded()}`);
    });
    const removeOther = h.companion.onCompanionPlay((postId) => {
      played.push(`other:${postId}`);
    });
    removeOther();

    expect(ask(h.network, PLAY_LINE).replies()).toEqual([
      { v: 1, type: 'error', code: 'signed-out' },
    ]);
    expect(played).toEqual([]);

    const signOut = h.companion.reportCompanionSession(true);
    expect(ask(h.network, PLAY_LINE).replies()).toEqual([{ v: 1, type: 'ok' }]);
    expect(played).toEqual(['kept:abc:true']);
    signOut();
    removeKept();
    stop();
  });
});
