import type {
  CompanionResponse,
  DecodedRequest,
  OIDCStatus,
  TvSignInCode,
} from '@sinkplane/shared';

const MS_PER_SECOND = 1000;

export const DEFAULT_TV_NAME = 'Sinkplane TV';
export const COMPANION_CONNECTION_TIMEOUT_MS = 5000;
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

export interface CompanionAnswer {
  readonly response: CompanionResponse;
  readonly playPostId: string | null;
}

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
  };
}

export function answerCompanionRequest(
  decoded: DecodedRequest,
  state: CompanionState,
  now: number,
): CompanionAnswer {
  if ('error' in decoded) {
    return { response: { type: 'error', code: decoded.error }, playPostId: null };
  }
  const { request } = decoded;
  if (request.type === 'status') {
    return { response: statusOf(state, now), playPostId: null };
  }
  return state.signedIn
    ? { response: { type: 'ok' }, playPostId: request.postId }
    : { response: { type: 'error', code: 'signed-out' }, playPostId: null };
}

export function tvName(deviceName: string | null): string {
  const trimmed = deviceName?.trim() ?? '';
  return trimmed === '' ? DEFAULT_TV_NAME : trimmed;
}

export function isVideoPath(pathname: string): boolean {
  return pathname.startsWith('/video/');
}
