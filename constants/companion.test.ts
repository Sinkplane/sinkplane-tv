import {
  answerCompanionRequest,
  DEFAULT_TV_NAME,
  isVideoPath,
  QUEUE_UNAVAILABLE,
  liveSignInCode,
  signInCodeAt,
  tvName,
  type CompanionState,
} from '@/constants/companion';

const NOW = 1_000_000;
const CODE = { userCode: 'MKCB-YRWE', expiresAt: NOW + 90_500 };

const signedOut: CompanionState = { name: 'Living Room', signedIn: false, code: CODE };
const signedIn: CompanionState = { name: 'Living Room', signedIn: true, code: null };

describe('liveSignInCode', () => {
  it('is the code while the flow is polling', () => {
    expect(liveSignInCode('polling', 'MKCB-YRWE', 5)).toEqual({
      userCode: 'MKCB-YRWE',
      expiresAt: 5,
    });
  });

  it.each(['idle', 'requesting', 'success', 'error', 'expired'] as const)(
    'is null while the flow is %s',
    (status) => {
      expect(liveSignInCode(status, 'MKCB-YRWE', 5)).toBeNull();
    },
  );

  it('is null without a code or an expiry', () => {
    expect(liveSignInCode('polling', null, 5)).toBeNull();
    expect(liveSignInCode('polling', 'MKCB-YRWE', null)).toBeNull();
  });
});

describe('signInCodeAt', () => {
  it('counts whole seconds left', () => {
    expect(signInCodeAt(CODE, NOW)).toEqual({ userCode: 'MKCB-YRWE', expiresInSeconds: 90 });
  });

  it('keeps the last second', () => {
    expect(signInCodeAt(CODE, CODE.expiresAt - 1000)).toEqual({
      userCode: 'MKCB-YRWE',
      expiresInSeconds: 1,
    });
  });

  it('drops a code with under a second left, or none', () => {
    expect(signInCodeAt(CODE, CODE.expiresAt - 999)).toBeNull();
    expect(signInCodeAt(CODE, CODE.expiresAt)).toBeNull();
    expect(signInCodeAt(null, NOW)).toBeNull();
  });
});

describe('answerCompanionRequest', () => {
  it('reports a signed-out TV with its code', () => {
    expect(answerCompanionRequest({ request: { type: 'status' } }, signedOut, NOW)).toEqual({
      response: {
        type: 'status',
        name: 'Living Room',
        signedIn: false,
        signIn: { userCode: 'MKCB-YRWE', expiresInSeconds: 90 },
        features: ['queue'],
      },
      playPostId: null,
    });
  });

  it('reports a signed-in TV without a code, even if one lingers', () => {
    expect(
      answerCompanionRequest({ request: { type: 'status' } }, { ...signedIn, code: CODE }, NOW),
    ).toEqual({
      response: {
        type: 'status',
        name: 'Living Room',
        signedIn: true,
        signIn: null,
        features: ['queue'],
      },
      playPostId: null,
    });
  });

  it('plays only when signed in', () => {
    const request = { request: { type: 'play', postId: 'abc' } } as const;
    expect(answerCompanionRequest(request, signedIn, NOW)).toEqual({
      response: { type: 'ok' },
      playPostId: 'abc',
    });
    expect(answerCompanionRequest(request, signedOut, NOW)).toEqual({
      response: { type: 'error', code: 'signed-out' },
      playPostId: null,
    });
  });

  it('queues only when signed in, without answering yet', () => {
    const request = { request: { type: 'queue', postId: 'abc' } } as const;
    expect(answerCompanionRequest(request, signedIn, NOW)).toEqual({ queuePostId: 'abc' });
    expect(answerCompanionRequest(request, signedOut, NOW)).toEqual({
      response: { type: 'error', code: 'signed-out' },
      playPostId: null,
    });
  });

  it('answers a decoding error with that error', () => {
    expect(answerCompanionRequest({ error: 'unsupported-version' }, signedIn, NOW)).toEqual({
      response: { type: 'error', code: 'unsupported-version' },
      playPostId: null,
    });
  });
});

describe('QUEUE_UNAVAILABLE', () => {
  it('is the unavailable error', () => {
    expect(QUEUE_UNAVAILABLE).toEqual({ type: 'error', code: 'unavailable' });
  });
});

describe('tvName', () => {
  it('is the trimmed device name', () => {
    expect(tvName('  Living Room ')).toBe('Living Room');
  });

  it('falls back when the device has no name', () => {
    expect(tvName(null)).toBe(DEFAULT_TV_NAME);
    expect(tvName('   ')).toBe(DEFAULT_TV_NAME);
    expect(DEFAULT_TV_NAME).toBe('Sinkplane TV');
  });
});

describe('isVideoPath', () => {
  it('matches the video page only', () => {
    expect(isVideoPath('/video/abc')).toBe(true);
    expect(isVideoPath('/')).toBe(false);
    expect(isVideoPath('/history')).toBe(false);
    expect(isVideoPath('/live/video/abc')).toBe(false);
  });
});
