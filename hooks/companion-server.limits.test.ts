import {
  ask,
  type CompanionHarness,
  flush,
  listening,
  loadCompanion,
  mockCryptoModule,
  mockNetwork,
  mockSecureStoreModule,
  STATUS_LINE,
} from '@/__tests__/unit/doubles/companion-harness';
import type { MockTcpSocket } from '@/__tests__/e2e/helpers/mock-companion-network';

jest.mock('react-native-tcp-socket', () => mockNetwork().mockCompanionTcpModule());
jest.mock('react-native-zeroconf', () => mockNetwork().mockCompanionZeroconfModule());
jest.mock('expo-secure-store', () => mockSecureStoreModule());
jest.mock('expo-crypto', () => mockCryptoModule());
jest.mock('expo-device', () => ({ deviceName: 'Den TV' }));

const PLAY_LINE = '{"v":1,"type":"play","postId":"abc"}\n';
const STATUS_JSON = '{"v":1,"type":"status"}';
const MAX_LINE = 4096;
const MAX_CONNECTIONS = 8;
const DEADLINE_MS = 5000;

let h: CompanionHarness;

beforeEach(() => {
  h = loadCompanion();
});

afterEach(() => {
  for (const socket of h.network.mockTcpState.sockets) {
    socket.destroy();
  }
  h.consoleError.mockRestore();
  jest.useRealTimers();
});

const appStateListener = (): ((status: 'active' | 'background' | 'inactive') => void) => {
  const call = h.addEventListener.mock.calls.at(-1);
  if (call === undefined) {
    throw new Error('No AppState listener');
  }
  return call[1];
};

const openConnections = (count: number): MockTcpSocket[] =>
  Array.from({ length: count }, () => listening(h.network).connect());

const padded = (length: number): string =>
  `${STATUS_JSON}${' '.repeat(length - STATUS_JSON.length)}\n`;

describe('line length', () => {
  beforeEach(async () => {
    h.companion.startCompanionServer();
    await flush();
  });

  it('answers a complete line longer than a line may be as a bad request', () => {
    const socket = ask(h.network, padded(6000));

    expect(socket.replies()).toEqual([{ v: 1, type: 'error', code: 'bad-request' }]);
  });

  it('still answers a complete line of exactly the longest length', () => {
    const socket = ask(h.network, padded(MAX_LINE));

    expect(socket.replies()).toEqual([
      { v: 1, type: 'status', name: 'Den TV', signedIn: false, signIn: null, features: ['queue'] },
    ]);
  });
});

describe('connection deadline', () => {
  beforeEach(async () => {
    h.companion.startCompanionServer();
    await flush();
    jest.useFakeTimers();
  });

  it('does not destroy a connection that already closed normally', () => {
    const socket = ask(h.network, STATUS_LINE);
    expect(socket.ended).toBe(true);

    jest.advanceTimersByTime(DEADLINE_MS);

    expect(socket.destroyed).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('ignores a play line that arrives on a connection the deadline destroyed', () => {
    const played: string[] = [];
    h.companion.reportCompanionSession(true);
    h.companion.onCompanionPlay((postId) => {
      played.push(postId);
    });
    const socket = listening(h.network).connect();

    jest.advanceTimersByTime(DEADLINE_MS);
    expect(socket.destroyed).toBe(true);
    socket.sendText(PLAY_LINE);

    expect(socket.writes).toEqual([]);
    expect(played).toEqual([]);
  });
});

describe('connection limit', () => {
  beforeEach(async () => {
    h.companion.startCompanionServer();
    await flush();
  });

  it('destroys the connection over the limit without a reply, and accepts again once one closes', () => {
    const open = openConnections(MAX_CONNECTIONS);
    expect(open.every((socket) => !socket.destroyed)).toBe(true);

    const over = listening(h.network).connect();
    over.sendText(STATUS_LINE);

    expect(over.destroyed).toBe(true);
    expect(over.writes).toEqual([]);
    expect(open.every((socket) => !socket.destroyed)).toBe(true);

    open[0]?.destroy();
    const next = ask(h.network, STATUS_LINE);

    expect(next.destroyed).toBe(false);
    expect(next.replies()).toHaveLength(1);
  });

  it('frees a place when a connection is answered and closed', () => {
    openConnections(MAX_CONNECTIONS - 1);
    expect(ask(h.network, STATUS_LINE).replies()).toHaveLength(1);

    const next = ask(h.network, STATUS_LINE);

    expect(next.destroyed).toBe(false);
    expect(next.replies()).toHaveLength(1);
  });
});

describe('stopping with connections open', () => {
  it('destroys every open connection and any delivered after the stop', async () => {
    const stop = h.companion.startCompanionServer();
    await flush();
    const server = listening(h.network);
    const open = openConnections(2);
    const answered = ask(h.network, STATUS_LINE);

    stop();
    const late = server.connect();
    late.sendText(STATUS_LINE);

    expect(open.map((socket) => socket.destroyed)).toEqual([true, true]);
    expect(answered.destroyed).toBe(false);
    expect(late.destroyed).toBe(true);
    expect(late.writes).toEqual([]);
  });

  it('does not play a post sent on a connection left open when the app went to the background', async () => {
    const played: string[] = [];
    h.companion.startCompanionServer();
    await flush();
    h.companion.reportCompanionSession(true);
    h.companion.onCompanionPlay((postId) => {
      played.push(postId);
    });
    const socket = listening(h.network).connect();

    appStateListener()('background');
    expect(socket.destroyed).toBe(true);
    socket.sendText(PLAY_LINE);

    expect(socket.writes).toEqual([]);
    expect(played).toEqual([]);
  });

  it('closes a server that finished binding after the stop', async () => {
    h.network.mockTcpState.deferListen = true;
    const stop = h.companion.startCompanionServer();
    stop();
    await flush();

    expect(h.network.mockTcpState.servers[0]?.listening).toBe(false);
    expect(h.network.mockZeroconfState.published).toEqual([]);
  });
});
