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
  type CompanionState,
} from '@/constants/companion';
import { logError } from '@/constants/log';

export interface CompanionHandlers {
  readonly state: () => CompanionState;
  readonly play: (postId: string) => void;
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

export function answerCompanionConnection(socket: Socket, handlers: CompanionHandlers): void {
  let answered = false;
  const answer = (decoded: DecodedRequest): void => {
    if (answered || socket.destroyed) {
      return;
    }
    answered = true;
    const { response, playPostId } = answerCompanionRequest(decoded, handlers.state(), Date.now());
    reply(socket, response);
    if (playPostId !== null) {
      handlers.play(playPostId);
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
