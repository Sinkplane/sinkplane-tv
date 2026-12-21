import { AppState, type AppStateStatus } from 'react-native';
import TcpSocket from 'react-native-tcp-socket';
import Zeroconf from 'react-native-zeroconf';
import {
  COMPANION_PORT,
  COMPANION_PROTOCOL_VERSION,
  COMPANION_SERVICE_PROTOCOL,
  COMPANION_SERVICE_TYPE,
  COMPANION_TXT_ID,
  COMPANION_TXT_VERSION,
} from '@sinkplane/shared';

import {
  type CompanionCode,
  type CompanionState,
  COMPANION_MAX_CONNECTIONS,
  DEFAULT_TV_NAME,
} from '@/constants/companion';
import { logError } from '@/constants/log';
import { answerCompanionConnection, type QueueHandler } from '@/hooks/companion-connection';
import { loadCompanionIdentity } from '@/hooks/companion-identity';

type PlayListener = (postId: string) => void;
type Server = ReturnType<typeof TcpSocket.createServer>;
type Socket = TcpSocket.Socket;
type Stop = () => void;

const ANY_HOST = '0.0.0.0';
const ANY_PORT = 0;
const BONJOUR_DOMAIN = 'local.';

let advertisedName = DEFAULT_TV_NAME;
let signedIn = false;
let signInCode: CompanionCode | null = null;
const playListeners = new Set<PlayListener>();
let queueHandler: QueueHandler | null = null;

function currentState(): CompanionState {
  return { name: advertisedName, signedIn, code: signInCode };
}

function play(postId: string): void {
  for (const listener of playListeners) {
    listener(postId);
  }
}

function queue(postId: string, signal: AbortSignal): ReturnType<QueueHandler> {
  return queueHandler === null ? Promise.resolve(null) : queueHandler(postId, signal);
}

export function reportCompanionSession(isSignedIn: boolean): Stop {
  signedIn = isSignedIn;
  return () => {
    signedIn = false;
  };
}

export function showCompanionSignInCode(code: CompanionCode | null): Stop {
  signInCode = code;
  return () => {
    signInCode = null;
  };
}

export function onCompanionPlay(listener: PlayListener): Stop {
  playListeners.add(listener);
  return () => {
    playListeners.delete(listener);
  };
}

export function handleCompanionQueue(handler: QueueHandler): Stop {
  queueHandler = handler;
  return () => {
    if (queueHandler === handler) {
      queueHandler = null;
    }
  };
}

function listenOn(server: Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ port, host: ANY_HOST }, () => {
      server.off('error', reject);
      resolve();
    });
  });
}

async function listenOnFreePort(server: Server): Promise<number> {
  try {
    await listenOn(server, COMPANION_PORT);
  } catch {
    await listenOn(server, ANY_PORT);
  }
  const address = server.address();
  if (address === null) {
    throw new Error('The companion server has no address');
  }
  return address.port;
}

async function publish(zeroconf: Zeroconf, port: number): Promise<string> {
  const identity = await loadCompanionIdentity();
  const service = await zeroconf.publishService({
    type: COMPANION_SERVICE_TYPE,
    protocol: COMPANION_SERVICE_PROTOCOL,
    domain: BONJOUR_DOMAIN,
    name: identity.name,
    port,
    txt: {
      [COMPANION_TXT_VERSION]: String(COMPANION_PROTOCOL_VERSION),
      [COMPANION_TXT_ID]: identity.id,
    },
  });
  return service.name;
}

function unpublish(zeroconf: Zeroconf, name: string): void {
  zeroconf.unpublishService(name).catch((error: unknown) => {
    logError('[Companion] Could not unpublish:', error);
  });
}

class CompanionRun {
  private stopped = false;
  private publishedName: string | null = null;
  private readonly sockets = new Set<Socket>();
  private readonly zeroconf = new Zeroconf();
  private readonly server = TcpSocket.createServer((socket) => {
    this.accept(socket);
  });

  start(): void {
    this.zeroconf.on('error', (error) => {
      logError('[Companion] Bonjour error:', error);
    });
    this.advertise().catch((error: unknown) => {
      logError('[Companion] Could not start:', error);
    });
  }

  stop(): void {
    this.stopped = true;
    this.server.close();
    for (const socket of this.sockets) {
      socket.destroy();
    }
    this.sockets.clear();
    if (this.publishedName !== null) {
      unpublish(this.zeroconf, this.publishedName);
    }
    this.zeroconf.removeDeviceListeners();
  }

  private accept(socket: Socket): void {
    if (this.stopped || this.sockets.size >= COMPANION_MAX_CONNECTIONS) {
      socket.destroy();
      return;
    }
    this.sockets.add(socket);
    socket.on('close', () => {
      this.sockets.delete(socket);
    });
    answerCompanionConnection(socket, { state: currentState, play, queue });
  }

  private isStopped(): boolean {
    return this.stopped;
  }

  private async advertise(): Promise<void> {
    const port = await listenOnFreePort(this.server);
    if (this.isStopped()) {
      this.server.close();
      return;
    }
    this.server.on('error', (error) => {
      logError('[Companion] Server error:', error);
    });
    const name = await publish(this.zeroconf, port);
    if (this.isStopped()) {
      unpublish(this.zeroconf, name);
      return;
    }
    this.publishedName = name;
    advertisedName = name;
  }
}

function runServer(): Stop {
  const run = new CompanionRun();
  run.start();
  return () => {
    run.stop();
  };
}

function nextRun(status: AppStateStatus, stop: Stop | null): Stop | null {
  if (status === 'background') {
    stop?.();
    return null;
  }
  return status === 'active' && stop === null ? runServer() : stop;
}

export function startCompanionServer(): Stop {
  let stop: Stop | null = runServer();
  const subscription = AppState.addEventListener('change', (status) => {
    stop = nextRun(status, stop);
  });
  return () => {
    subscription.remove();
    stop?.();
  };
}
