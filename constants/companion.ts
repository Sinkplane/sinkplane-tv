import {
  COMPANION_FEATURES,
  type CompanionResponse,
  type DecodedRequest,
  type OIDCStatus,
  type TvSignInCode,
} from '@sinkplane/shared';

const MS_PER_SECOND = 1000;

export const DEFAULT_TV_NAME = 'Sinkplane TV';
export const COMPANION_CONNECTION_TIMEOUT_MS = 5000;
export const COMPANION_QUEUE_TIMEOUT_MS = 3000;
export const COMPANION_MAX_CONNECTIONS = 8;
export const COMPANION_ID_KEY = 'sinkplane.companion.id';

export interface CompanionCode {
  readonly userCode: string;
  readonly expiresAt: number;
}

export interface CompanionState {
  readonly name: string;
  readonly signedIn: boolean;
  readonly code: CompanionCode | null;
}

interface CompanionAnswer {
  readonly response: CompanionResponse;
  readonly playPostId: string | null;
}

export type CompanionOutcome = CompanionAnswer | { readonly queuePostId: string };

export const QUEUE_UNAVAILABLE: CompanionResponse = { type: 'error', code: 'unavailable' };

export function liveSignInCode(
  status: OIDCStatus,
  userCode: string | null,
  expiresAt: number | null,
): CompanionCode | null {
  if (status !== 'polling' || userCode === null || expiresAt === null) {
    return null;
  }
  return { userCode, expiresAt };
}

export function signInCodeAt(code: CompanionCode | null, now: number): TvSignInCode | null {
  if (code === null) {
    return null;
  }
  const expiresInSeconds = Math.floor((code.expiresAt - now) / MS_PER_SECOND);
  return expiresInSeconds > 0 ? { userCode: code.userCode, expiresInSeconds } : null;
}

function statusOf(state: CompanionState, now: number): CompanionResponse {
  return {
    type: 'status',
    name: state.name,
    signedIn: state.signedIn,
    signIn: state.signedIn ? null : signInCodeAt(state.code, now),
    features: COMPANION_FEATURES,
  };
}

const SIGNED_OUT: CompanionAnswer = {
  response: { type: 'error', code: 'signed-out' },
  playPostId: null,
};

export function answerCompanionRequest(
  decoded: DecodedRequest,
  state: CompanionState,
  now: number,
): CompanionOutcome {
  if ('error' in decoded) {
    return { response: { type: 'error', code: decoded.error }, playPostId: null };
  }
  const { request } = decoded;
  if (request.type === 'status') {
    return { response: statusOf(state, now), playPostId: null };
  }
  if (!state.signedIn) {
    return SIGNED_OUT;
  }
  return request.type === 'play'
    ? { response: { type: 'ok' }, playPostId: request.postId }
    : { queuePostId: request.postId };
}

export function tvName(deviceName: string | null): string {
  const trimmed = deviceName?.trim() ?? '';
  return trimmed === '' ? DEFAULT_TV_NAME : trimmed;
}

export function isVideoPath(pathname: string): boolean {
  return pathname.startsWith('/video/');
}
