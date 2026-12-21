import type { MockTcpSocket } from '@/__tests__/e2e/helpers/mock-companion-network';
import {
  ask,
  type CompanionHarness,
  flush,
  listening,
  loadCompanion,
  mockCryptoModule,
  mockNetwork,
  mockSecureStoreModule,
} from '@/__tests__/unit/doubles/companion-harness';
import type { QueueAdd } from '@/hooks/companion-connection';

jest.mock('react-native-tcp-socket', () => mockNetwork().mockCompanionTcpModule());
jest.mock('react-native-zeroconf', () => mockNetwork().mockCompanionZeroconfModule());
jest.mock('expo-secure-store', () => mockSecureStoreModule());
jest.mock('expo-crypto', () => mockCryptoModule());
jest.mock('expo-device', () => ({ deviceName: 'Den TV' }));

const QUEUE_LINE = '{"v":1,"type":"queue","postId":"abc"}\n';
const OK = { v: 1, type: 'ok' };
const UNAVAILABLE = { v: 1, type: 'error', code: 'unavailable' };

interface Deferred {
  readonly promise: Promise<QueueAdd | null>;
  readonly resolve: (add: QueueAdd | null) => void;
  readonly reject: (error: Error) => void;
}

function deferred(): Deferred {
  let resolve: Deferred['resolve'] = () => undefined;
  let reject: Deferred['reject'] = () => undefined;
  const promise = new Promise<QueueAdd | null>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

const grant = (): Promise<QueueAdd> => Promise.resolve(() => true);

const flushMicrotasks = async (): Promise<void> => {
  for (let i = 0; i < 5; i += 1) {
    await Promise.resolve();
  }
};

const silentDestroy = (socket: MockTcpSocket): void => {
  Object.assign(socket, {
    destroy: () => {
      Object.assign(socket, { destroyed: true });
      return socket;
    },
  });
};

let h: CompanionHarness;
let stopServer: () => void;
let stopSession: () => void;
const stops: (() => void)[] = [];

function register(handler: Parameters<CompanionHarness['companion']['handleCompanionQueue']>[0]) {
  stops.push(h.companion.handleCompanionQueue(handler));
}

beforeEach(async () => {
  h = loadCompanion();
  stopServer = h.companion.startCompanionServer();
  await flush();
  stopSession = h.companion.reportCompanionSession(true);
});

afterEach(() => {
  for (const stop of stops.splice(0)) {
    stop();
  }
  stopSession();
  stopServer();
  for (const socket of h.network.mockTcpState.sockets) {
    socket.emit('close', false);
  }
  h.consoleError.mockRestore();
  jest.useRealTimers();
});

const appStateListener = (): ((status: 'active' | 'background') => void) => {
  const call = h.addEventListener.mock.calls.at(-1);
  if (call === undefined) {
    throw new Error('No AppState listener');
  }
  return call[1];
};

describe('queue requests', () => {
  it('looks up, then commits and replies ok once the handler resolves', async () => {
    const pending = deferred();
    const add = jest.fn(() => true);
    const handler = jest.fn(() => pending.promise);
    register(handler);

    const socket = ask(h.network, QUEUE_LINE);
    expect(handler.mock.calls[0]).toEqual(['abc', expect.any(AbortSignal)]);
    expect(socket.replies()).toEqual([]);
    expect(add).not.toHaveBeenCalled();

    pending.resolve(add);
    await flush();

    expect(add).toHaveBeenCalledTimes(1);
    expect(socket.replies()).toEqual([OK]);
    expect(socket.ended).toBe(true);
  });

  it('answers unavailable when the lookup finds nothing', async () => {
    register(() => Promise.resolve(null));

    const socket = ask(h.network, QUEUE_LINE);
    await flush();

    expect(socket.replies()).toEqual([UNAVAILABLE]);
  });

  it('answers unavailable when the add declines', async () => {
    const add = jest.fn(() => false);
    register(() => Promise.resolve(add));

    const socket = ask(h.network, QUEUE_LINE);
    await flush();

    expect(add).toHaveBeenCalledTimes(1);
    expect(socket.replies()).toEqual([UNAVAILABLE]);
  });

  it('answers unavailable without a handler', async () => {
    const socket = ask(h.network, QUEUE_LINE);
    await flush();

    expect(socket.replies()).toEqual([UNAVAILABLE]);
    expect(socket.ended).toBe(true);
  });

  it('answers signed-out without calling the handler while signed out', async () => {
    stopSession();
    const handler = jest.fn(() => Promise.resolve(null));
    register(handler);

    const socket = ask(h.network, QUEUE_LINE);
    await flush();

    expect(handler).not.toHaveBeenCalled();
    expect(socket.replies()).toEqual([{ v: 1, type: 'error', code: 'signed-out' }]);
  });

  it('does not add when the TV signed out between the lookup and the commit', async () => {
    const pending = deferred();
    const add = jest.fn(() => true);
    register(() => pending.promise);

    const socket = ask(h.network, QUEUE_LINE);
    stopSession();
    pending.resolve(add);
    await flush();

    expect(add).not.toHaveBeenCalled();
    expect(socket.replies()).toEqual([UNAVAILABLE]);
  });

  it('logs a rejected handler and answers unavailable', async () => {
    const failure = new Error('boom');
    register(() => Promise.reject(failure));

    const socket = ask(h.network, QUEUE_LINE);
    await flush();

    expect(h.consoleError).toHaveBeenCalledWith('[Companion] Queue failed:', failure);
    expect(socket.replies()).toEqual([UNAVAILABLE]);
  });
});

describe('queue requests that run out of time or lose the phone', () => {
  it('answers unavailable at 3 s when the handler never settles, and ignores a late add', async () => {
    jest.useFakeTimers();
    const pending = deferred();
    const add = jest.fn(() => true);
    const signals: AbortSignal[] = [];
    register((_postId, signal) => {
      signals.push(signal);
      return pending.promise;
    });

    const socket = ask(h.network, QUEUE_LINE);
    jest.advanceTimersByTime(2999);
    expect(signals[0]?.aborted).toBe(false);
    expect(socket.replies()).toEqual([]);

    jest.advanceTimersByTime(1);
    expect(signals[0]?.aborted).toBe(true);
    expect(socket.replies()).toEqual([UNAVAILABLE]);

    pending.resolve(add);
    await flushMicrotasks();

    expect(add).not.toHaveBeenCalled();
    expect(socket.replies()).toEqual([UNAVAILABLE]);
  });

  it('stays quiet when a rejection arrives after the timeout', async () => {
    jest.useFakeTimers();
    const pending = deferred();
    register(() => pending.promise);

    const socket = ask(h.network, QUEUE_LINE);
    jest.advanceTimersByTime(3000);
    pending.reject(new Error('late'));
    await flushMicrotasks();

    expect(h.consoleError).toHaveBeenCalledWith('[Companion] Queue failed:', new Error('late'));
    expect(socket.replies()).toEqual([UNAVAILABLE]);
  });

  it('aborts and ignores a late add when the phone hangs up with a close', async () => {
    const pending = deferred();
    const add = jest.fn(() => true);
    const signals: AbortSignal[] = [];
    register((_postId, signal) => {
      signals.push(signal);
      return pending.promise;
    });

    const socket = ask(h.network, QUEUE_LINE);
    socket.destroy();
    expect(signals[0]?.aborted).toBe(true);

    pending.resolve(add);
    await flush();

    expect(add).not.toHaveBeenCalled();
    expect(socket.replies()).toEqual([]);
  });

  it('aborts and ignores a late add when the phone half-closes with only an end', async () => {
    const pending = deferred();
    const add = jest.fn(() => true);
    const signals: AbortSignal[] = [];
    register((_postId, signal) => {
      signals.push(signal);
      return pending.promise;
    });

    const socket = ask(h.network, QUEUE_LINE);
    socket.emit('end');
    expect(signals[0]?.aborted).toBe(true);

    pending.resolve(add);
    await flush();

    expect(add).not.toHaveBeenCalled();
    expect(socket.replies()).toEqual([]);
    expect(socket.ended).toBe(false);
  });

  it('ignores a late add when the app backgrounds and destroy emits no close', async () => {
    const pending = deferred();
    const add = jest.fn(() => true);
    register(() => pending.promise);

    const socket = listening(h.network).connect();
    silentDestroy(socket);
    socket.sendText(QUEUE_LINE);
    appStateListener()('background');
    expect(socket.destroyed).toBe(true);

    pending.resolve(add);
    await flush();

    expect(add).not.toHaveBeenCalled();
    expect(socket.replies()).toEqual([]);
  });

  it('ignores a late add when the 5 s deadline destroys the socket without a close', async () => {
    jest.useFakeTimers();
    const pending = deferred();
    const add = jest.fn(() => true);
    register(() => pending.promise);

    const socket = listening(h.network).connect();
    silentDestroy(socket);
    jest.advanceTimersByTime(4500);
    socket.sendText(QUEUE_LINE);
    jest.advanceTimersByTime(500);
    expect(socket.destroyed).toBe(true);

    pending.resolve(add);
    await flushMicrotasks();

    expect(add).not.toHaveBeenCalled();
    expect(socket.replies()).toEqual([]);
  });
});

describe('handleCompanionQueue', () => {
  const answerOf = async (): Promise<unknown[]> => {
    const socket = ask(h.network, QUEUE_LINE);
    await flush();
    return socket.replies();
  };

  it('uses the latest handler', async () => {
    const first = jest.fn(grant);
    const second = jest.fn(grant);
    register(first);
    register(second);

    await answerOf();

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('keeps a newer handler when a stale cleanup runs', async () => {
    const removeFirst = h.companion.handleCompanionQueue(() => grant());
    register(() => grant());

    removeFirst();

    expect(await answerOf()).toEqual([OK]);
  });

  it('clears the current handler on cleanup', async () => {
    const remove = h.companion.handleCompanionQueue(grant);

    remove();

    expect(await answerOf()).toEqual([UNAVAILABLE]);
  });
});
