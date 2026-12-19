type Listener = (...args: unknown[]) => void;

class MockEmitter {
  private readonly listeners = new Map<string, Listener[]>();

  on(event: string, listener: Listener): this {
    this.listeners.set(event, [...this.listenersOf(event), listener]);
    return this;
  }

  once(event: string, listener: Listener): this {
    const wrapped: Listener = (...args) => {
      this.off(event, wrapped);
      listener(...args);
    };
    return this.on(event, wrapped);
  }

  off(event: string, listener: Listener): this {
    this.listeners.set(
      event,
      this.listenersOf(event).filter((candidate) => candidate !== listener),
    );
    return this;
  }

  emit(event: string, ...args: unknown[]): void {
    for (const listener of this.listenersOf(event)) {
      listener(...args);
    }
  }

  listenerCount(event: string): number {
    return this.listenersOf(event).length;
  }

  private listenersOf(event: string): Listener[] {
    return this.listeners.get(event) ?? [];
  }
}

export class MockTcpSocket extends MockEmitter {
  writes: string[] = [];
  encoding: string | null = null;
  ended = false;
  destroyed = false;
  endThrows = false;

  setEncoding(encoding: string): this {
    this.encoding = encoding;
    return this;
  }

  write(data: string): boolean {
    this.writes.push(data);
    return true;
  }

  end(data?: string): this {
    if (this.endThrows) {
      throw new Error('socket already closed');
    }
    if (data !== undefined) {
      this.writes.push(data);
    }
    this.ended = true;
    this.emit('close', false);
    return this;
  }

  destroy(): this {
    if (!this.destroyed) {
      this.destroyed = true;
      this.emit('close', false);
    }
    return this;
  }

  sendText(text: string): void {
    this.emit('data', text);
  }

  sendBuffer(text: string): void {
    this.emit('data', Buffer.from(text, 'utf8'));
  }

  fail(error: Error = new Error('connection reset')): void {
    this.emit('error', error);
  }

  replies(): unknown[] {
    return this.writes
      .join('')
      .split('\n')
      .filter((line) => line !== '')
      .map((line): unknown => JSON.parse(line));
  }
}

type ConnectionHandler = (socket: MockTcpSocket) => void;

interface ListenOptions {
  readonly port: number;
  readonly host?: string;
}

const FIRST_EPHEMERAL_PORT = 49152;

interface MockTcpState {
  readonly servers: MockTcpServer[];
  readonly sockets: MockTcpSocket[];
  readonly busyPorts: Set<number>;
  addressless: boolean;
  deferListen: boolean;
  nextEphemeralPort: number;
}

export const mockTcpState: MockTcpState = {
  servers: [],
  sockets: [],
  busyPorts: new Set<number>(),
  addressless: false,
  deferListen: false,
  nextEphemeralPort: FIRST_EPHEMERAL_PORT,
};

export class MockTcpServer extends MockEmitter {
  listening = false;
  closed = false;
  port: number | null = null;
  host: string | null = null;

  private readonly connectionHandler: ConnectionHandler;

  constructor(connectionHandler: ConnectionHandler) {
    super();
    this.connectionHandler = connectionHandler;
    mockTcpState.servers.push(this);
  }

  listen(options: ListenOptions, callback?: () => void): this {
    if (mockTcpState.busyPorts.has(options.port)) {
      this.emit('error', new Error('EADDRINUSE'));
      return this;
    }
    this.port = options.port === 0 ? mockTcpState.nextEphemeralPort++ : options.port;
    this.host = options.host ?? null;
    if (mockTcpState.deferListen) {
      setImmediate(() => {
        this.listening = true;
        callback?.();
      });
      return this;
    }
    this.listening = true;
    callback?.();
    return this;
  }

  address(): { port: number; address: string; family: string } | null {
    if (mockTcpState.addressless || this.port === null) {
      return null;
    }
    return { port: this.port, address: this.host ?? '', family: 'IPv4' };
  }

  close(): this {
    this.closed = true;
    this.listening = false;
    return this;
  }

  connect(): MockTcpSocket {
    const socket = new MockTcpSocket();
    mockTcpState.sockets.push(socket);
    this.connectionHandler(socket);
    return socket;
  }
}

export interface MockPublishedService {
  readonly name: string;
  readonly type: string;
  readonly protocol: string;
  readonly domain?: string;
  readonly port: number;
  readonly txt?: Readonly<Record<string, string>>;
}

interface MockZeroconfState {
  readonly published: MockPublishedService[];
  readonly unpublished: string[];
  readonly instances: MockZeroconf[];
  publishError: Error | null;
  unpublishError: Error | null;
  publishedName: string | null;
}

export const mockZeroconfState: MockZeroconfState = {
  published: [],
  unpublished: [],
  instances: [],
  publishError: null,
  unpublishError: null,
  publishedName: null,
};

export class MockZeroconf extends MockEmitter {
  removedListeners = false;

  constructor() {
    super();
    mockZeroconfState.instances.push(this);
  }

  publishService(options: MockPublishedService): Promise<MockPublishedService> {
    if (mockZeroconfState.publishError !== null) {
      return Promise.reject(mockZeroconfState.publishError);
    }
    const service = { ...options, name: mockZeroconfState.publishedName ?? options.name };
    mockZeroconfState.published.push(service);
    return Promise.resolve(service);
  }

  unpublishService(name: string): Promise<null> {
    mockZeroconfState.unpublished.push(name);
    const index = mockZeroconfState.published.findIndex((service) => service.name === name);
    if (index !== -1) {
      mockZeroconfState.published.splice(index, 1);
    }
    return mockZeroconfState.unpublishError === null
      ? Promise.resolve(null)
      : Promise.reject(mockZeroconfState.unpublishError);
  }

  removeDeviceListeners(): void {
    this.removedListeners = true;
  }
}

export function resetCompanionNetwork(): void {
  mockTcpState.servers.length = 0;
  mockTcpState.sockets.length = 0;
  mockTcpState.busyPorts.clear();
  mockTcpState.addressless = false;
  mockTcpState.deferListen = false;
  mockTcpState.nextEphemeralPort = FIRST_EPHEMERAL_PORT;
  mockZeroconfState.published.length = 0;
  mockZeroconfState.unpublished.length = 0;
  mockZeroconfState.instances.length = 0;
  mockZeroconfState.publishError = null;
  mockZeroconfState.unpublishError = null;
  mockZeroconfState.publishedName = null;
}

export function mockCompanionTcpModule(): object {
  const createServer = (handler: ConnectionHandler): MockTcpServer => new MockTcpServer(handler);
  return Object.defineProperty({ default: { createServer }, createServer }, '__esModule', {
    value: true,
  });
}

export function mockCompanionZeroconfModule(): object {
  return Object.defineProperty({ default: MockZeroconf }, '__esModule', { value: true });
}
