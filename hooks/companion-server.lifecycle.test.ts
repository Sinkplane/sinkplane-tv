import {
  type CompanionHarness,
  flush,
  listening,
  loadCompanion,
  mockCryptoModule,
  mockNetwork,
  mockSecureStoreModule,
  mockSecureStoreState,
  STATUS_LINE,
} from '@/__tests__/unit/doubles/companion-harness';

jest.mock('react-native-tcp-socket', () => mockNetwork().mockCompanionTcpModule());
jest.mock('react-native-zeroconf', () => mockNetwork().mockCompanionZeroconfModule());
jest.mock('expo-secure-store', () => mockSecureStoreModule());
jest.mock('expo-crypto', () => mockCryptoModule());
jest.mock('expo-device', () => ({ deviceName: 'Den TV' }));

let h: CompanionHarness;

beforeEach(() => {
  h = loadCompanion();
});

afterEach(() => {
  h.consoleError.mockRestore();
});

const appStateListener = (): ((status: 'active' | 'background' | 'inactive') => void) => {
  const call = h.addEventListener.mock.calls.at(-1);
  if (call === undefined) {
    throw new Error('No AppState listener');
  }
  return call[1];
};

describe('connections', () => {
  beforeEach(async () => {
    h.companion.startCompanionServer();
    await flush();
  });

  it('reads UTF-8 and answers the first line only', () => {
    const socket = listening(h.network).connect();
    socket.sendBuffer('{"v":1,');
    socket.sendBuffer('"type":"status"}\nnot json\n');

    expect(socket.encoding).toBe('utf8');
    expect(socket.replies()).toEqual([
      { v: 1, type: 'status', name: 'Den TV', signedIn: false, signIn: null, features: ['queue'] },
    ]);
    expect(socket.ended).toBe(true);
    expect(socket.destroyed).toBe(false);
  });

  it('answers an oversize line once, as a bad request', () => {
    const socket = listening(h.network).connect();
    socket.sendText('x'.repeat(4097));
    socket.sendText('y'.repeat(4097));

    expect(socket.replies()).toEqual([{ v: 1, type: 'error', code: 'bad-request' }]);
  });

  it('closes a connection 5 s after it opened, even one still sending, and failed connections', () => {
    jest.useFakeTimers();
    try {
      const slow = listening(h.network).connect();
      slow.sendText('{"v":1,');
      jest.advanceTimersByTime(4999);
      slow.sendText('"type"');
      expect(slow.destroyed).toBe(false);
      jest.advanceTimersByTime(1);
      expect(slow.destroyed).toBe(true);
      expect(slow.writes).toEqual([]);
    } finally {
      jest.useRealTimers();
    }

    const failed = listening(h.network).connect();
    const reset = new Error('ECONNRESET');
    failed.fail(reset);
    expect(failed.destroyed).toBe(true);
    expect(h.consoleError).toHaveBeenCalledWith('[Companion] Connection error:', reset);
  });

  it('closes a connection it cannot reply on', () => {
    const socket = listening(h.network).connect();
    socket.endThrows = true;
    socket.sendText(STATUS_LINE);

    expect(socket.destroyed).toBe(true);
    expect(h.consoleError).toHaveBeenCalledWith(
      '[Companion] Reply failed:',
      new Error('socket already closed'),
    );
  });
});

describe('stopping', () => {
  it('closes the server and withdraws the advertisement', async () => {
    const stop = h.companion.startCompanionServer();
    await flush();
    const [server] = h.network.mockTcpState.servers;
    const [zeroconf] = h.network.mockZeroconfState.instances;

    stop();
    await flush();

    expect(server?.closed).toBe(true);
    expect(h.network.mockZeroconfState.unpublished).toEqual(['Den TV']);
    expect(h.network.mockZeroconfState.published).toEqual([]);
    expect(zeroconf?.removedListeners).toBe(true);
  });

  it('logs a failed withdrawal', async () => {
    const stop = h.companion.startCompanionServer();
    await flush();
    const failure = new Error('NOT_PUBLISHED');
    h.network.mockZeroconfState.unpublishError = failure;

    stop();
    await flush();

    expect(h.consoleError).toHaveBeenCalledWith('[Companion] Could not unpublish:', failure);
  });

  it('never advertises when stopped while starting to listen', async () => {
    const stop = h.companion.startCompanionServer();
    stop();
    await flush();

    expect(h.network.mockTcpState.servers[0]?.closed).toBe(true);
    expect(h.network.mockTcpState.servers[0]?.listening).toBe(false);
    expect(h.network.mockZeroconfState.published).toEqual([]);
    expect(h.network.mockZeroconfState.unpublished).toEqual([]);
  });

  it('withdraws an advertisement that lands after the stop', async () => {
    let release = (): void => undefined;
    mockSecureStoreState.pending = new Promise((resolve) => {
      release = resolve;
    });
    const stop = h.companion.startCompanionServer();
    await flush();
    stop();
    release();
    await flush();

    expect(h.network.mockZeroconfState.unpublished).toEqual(['Den TV']);
    expect(h.network.mockZeroconfState.published).toEqual([]);
  });

  it('stops in the background and starts again when active', async () => {
    const stop = h.companion.startCompanionServer();
    await flush();
    const onChange = appStateListener();

    onChange('inactive');
    onChange('active');
    expect(h.network.mockTcpState.servers).toHaveLength(1);

    onChange('background');
    await flush();
    expect(h.network.mockTcpState.servers[0]?.closed).toBe(true);
    expect(h.network.mockZeroconfState.published).toEqual([]);

    onChange('background');
    onChange('active');
    await flush();
    expect(h.network.mockTcpState.servers).toHaveLength(2);
    expect(listening(h.network)).toBe(h.network.mockTcpState.servers[1]);
    expect(h.network.mockZeroconfState.published).toHaveLength(1);

    expect(h.appStateSubscription.remove).not.toHaveBeenCalled();
    stop();
    expect(h.network.mockTcpState.servers[1]?.closed).toBe(true);
    expect(h.appStateSubscription.remove).toHaveBeenCalledTimes(1);
  });

  it('only unsubscribes when stopped in the background', async () => {
    const stop = h.companion.startCompanionServer();
    await flush();
    appStateListener()('background');

    stop();

    expect(h.network.mockTcpState.servers).toHaveLength(1);
  });

  it('stays stopped through an inactive event after the background', async () => {
    const stop = h.companion.startCompanionServer();
    await flush();
    const onChange = appStateListener();

    onChange('background');
    await flush();
    onChange('inactive');
    await flush();

    expect(h.network.mockTcpState.servers).toHaveLength(1);
    expect(h.network.mockZeroconfState.published).toEqual([]);
    stop();
  });
});
