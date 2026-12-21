import type TcpSocket from 'react-native-tcp-socket';
import {
  createLineReader,
  decodeCompanionRequest,
  encodeCompanionMessage,
  type CompanionResponse,
  type DecodedRequest,
} from '@sinkplane/shared';

import {
  answerCompanionRequest,
  COMPANION_CONNECTION_TIMEOUT_MS,
  COMPANION_QUEUE_TIMEOUT_MS,
  QUEUE_UNAVAILABLE,
  type CompanionState,
} from '@/constants/companion';
import { logError } from '@/constants/log';

export type QueueAdd = () => boolean;

export type QueueHandler = (postId: string, signal: AbortSignal) => Promise<QueueAdd | null>;

export interface CompanionHandlers {
  readonly state: () => CompanionState;
  readonly play: (postId: string) => void;
  readonly queue: QueueHandler;
}

type Socket = TcpSocket.Socket;

const OVERSIZE: DecodedRequest = { error: 'bad-request' };

function reply(socket: Socket, response: CompanionResponse): void {
  try {
    socket.end(encodeCompanionMessage(response));
  } catch (error) {
    logError('[Companion] Reply failed:', error);
    socket.destroy();
  }
}

function textOf(chunk: Buffer | string): string {
  return typeof chunk === 'string' ? chunk : chunk.toString('utf8');
}

const QUEUED: CompanionResponse = { type: 'ok' };

function commitQueue(add: QueueAdd | null, handlers: CompanionHandlers): CompanionResponse {
  return add !== null && handlers.state().signedIn && add() ? QUEUED : QUEUE_UNAVAILABLE;
}

function answerQueue(socket: Socket, handlers: CompanionHandlers, postId: string): void {
  const controller = new AbortController();
  const isOver = (): boolean => controller.signal.aborted || socket.destroyed;
  const timer = setTimeout(() => {
    finish(QUEUE_UNAVAILABLE);
  }, COMPANION_QUEUE_TIMEOUT_MS);
  function finish(response: CompanionResponse | null): void {
    if (controller.signal.aborted) {
      return;
    }
    clearTimeout(timer);
    controller.abort();
    if (response !== null && !socket.destroyed) {
      reply(socket, response);
    }
  }
  const hangUp = (): void => {
    finish(null);
  };
  socket.on('end', hangUp);
  socket.on('close', hangUp);
  handlers.queue(postId, controller.signal).then(
    (add) => {
      if (!isOver()) {
        finish(commitQueue(add, handlers));
      }
    },
    (error: unknown) => {
      logError('[Companion] Queue failed:', error);
      finish(QUEUE_UNAVAILABLE);
    },
  );
}

export function answerCompanionConnection(socket: Socket, handlers: CompanionHandlers): void {
  let answered = false;
  const answer = (decoded: DecodedRequest): void => {
    if (answered || socket.destroyed) {
      return;
    }
    answered = true;
    const outcome = answerCompanionRequest(decoded, handlers.state(), Date.now());
    if ('queuePostId' in outcome) {
      answerQueue(socket, handlers, outcome.queuePostId);
      return;
    }
    reply(socket, outcome.response);
    if (outcome.playPostId !== null) {
      handlers.play(outcome.playPostId);
    }
  };
  const read = createLineReader((line) => {
    answer(decodeCompanionRequest(line));
  });
  const deadline = setTimeout(() => {
    socket.destroy();
  }, COMPANION_CONNECTION_TIMEOUT_MS);
  socket.setEncoding('utf8');
  socket.on('close', () => {
    clearTimeout(deadline);
  });
  socket.on('data', (chunk) => {
    if (!read(textOf(chunk))) {
      answer(OVERSIZE);
    }
  });
  socket.on('error', (error) => {
    logError('[Companion] Connection error:', error);
    socket.destroy();
  });
}
