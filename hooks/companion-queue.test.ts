import { renderHook } from '@testing-library/react-native';
import { authenticatedFetch } from '@sinkplane/shared';

import type { QueueHandler } from '@/hooks/companion-connection';
import {
  lookUpQueuedVideo,
  reportQueueSession,
  takePhoneQueueRequests,
} from '@/hooks/companion-queue';
import { clearPlayQueue, usePlayQueue } from '@/hooks/play-queue';

jest.mock('@sinkplane/shared', () => ({
  ...jest.requireActual<object>('@sinkplane/shared'),
  authenticatedFetch: jest.fn(),
}));

const mockRegistered: { handler: QueueHandler | null; stops: number } = {
  handler: null,
  stops: 0,
};

jest.mock('@/hooks/companion-server', () => ({
  handleCompanionQueue: (handler: QueueHandler) => {
    mockRegistered.handler = handler;
    return () => {
      mockRegistered.stops += 1;
    };
  },
}));

const fetchMock = jest.mocked(authenticatedFetch);
const POST = { id: 'abc', title: 'A video', videoAttachments: [{ id: 'att' }] };

const respondWith = (body: unknown, ok = true): Response =>
  new Response(JSON.stringify(body), { status: ok ? 200 : 404 });

const queued = async (): Promise<readonly unknown[]> => {
  const { result } = await renderHook(() => usePlayQueue());
  return result.current;
};

const live = (): AbortSignal => new AbortController().signal;

const registeredHandler = (): QueueHandler => {
  if (mockRegistered.handler === null) {
    throw new Error('No handler registered');
  }
  return mockRegistered.handler;
};

let consoleError: jest.SpyInstance;
let endSession: () => void;

beforeEach(() => {
  clearPlayQueue();
  mockRegistered.handler = null;
  mockRegistered.stops = 0;
  fetchMock.mockImplementation(() => Promise.resolve(respondWith(POST)));
  endSession = reportQueueSession('tok');
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  endSession();
  consoleError.mockRestore();
});

describe('lookUpQueuedVideo', () => {
  it('returns the video it loaded without queuing it', async () => {
    const signal = live();

    await expect(lookUpQueuedVideo('abc', signal)).resolves.toEqual({
      id: 'abc',
      title: 'A video',
    });

    expect(fetchMock).toHaveBeenCalledWith('/api/v3/content/post?id=abc', 'tok', { signal });
    expect(await queued()).toEqual([]);
  });

  it.each([null, ''])('is null without a token (%p) and never fetches', async (token) => {
    endSession();
    endSession = reportQueueSession(token);

    await expect(lookUpQueuedVideo('abc', live())).resolves.toBeNull();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is null after the session stopped', async () => {
    endSession();

    await expect(lookUpQueuedVideo('abc', live())).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the token current at the time of the call', async () => {
    endSession = reportQueueSession('newer');

    await lookUpQueuedVideo('abc', live());

    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), 'newer', expect.anything());
  });

  it('is null when the post is not found', async () => {
    fetchMock.mockResolvedValue(respondWith({ message: 'nope' }, false));

    await expect(lookUpQueuedVideo('abc', live())).resolves.toBeNull();
  });

  it.each([
    ['null', null],
    ['a string', 'post'],
    ['another post', { ...POST, id: 'other' }],
    ['no attachments key', { id: 'abc', title: 'A video' }],
    ['attachments not an array', { ...POST, videoAttachments: 'x' }],
    ['no video attachments', { ...POST, videoAttachments: [] }],
    ['no title', { id: 'abc', videoAttachments: [{ id: 'att' }] }],
    ['a non-string title', { ...POST, title: 7 }],
  ])('is null for a body that is %s', async (_name, body) => {
    fetchMock.mockResolvedValue(respondWith(body));

    await expect(lookUpQueuedVideo('abc', live())).resolves.toBeNull();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('logs a failing fetch and is null', async () => {
    const failure = new Error('offline');
    fetchMock.mockRejectedValue(failure);

    await expect(lookUpQueuedVideo('abc', live())).resolves.toBeNull();
    expect(consoleError).toHaveBeenCalledWith(
      '[Companion] Could not load a post to queue:',
      failure,
    );
  });

  it('logs a body that is not JSON and is null', async () => {
    fetchMock.mockResolvedValue(new Response('<html>'));

    await expect(lookUpQueuedVideo('abc', live())).resolves.toBeNull();
    expect(consoleError).toHaveBeenCalledWith(
      '[Companion] Could not load a post to queue:',
      expect.objectContaining({ name: 'SyntaxError' }),
    );
  });

  it('does not log a failure caused by the abort', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(() => {
      controller.abort();
      return Promise.reject(new Error('aborted'));
    });

    await expect(lookUpQueuedVideo('abc', controller.signal)).resolves.toBeNull();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('encodes the post id in the path', async () => {
    await lookUpQueuedVideo('a b&c', live());

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v3/content/post?id=a%20b%26c',
      'tok',
      expect.anything(),
    );
  });
});

describe('takePhoneQueueRequests', () => {
  it('registers a handler that finds nothing for an unknown post', async () => {
    fetchMock.mockResolvedValue(respondWith({}, false));
    const stop = takePhoneQueueRequests();

    await expect(registeredHandler()('abc', live())).resolves.toBeNull();

    stop();
  });

  it('hands back an add that appends the video while registered, once per post', async () => {
    const stop = takePhoneQueueRequests();

    const add = await registeredHandler()('abc', live());

    expect(await queued()).toEqual([]);
    expect(add?.()).toBe(true);
    expect(add?.()).toBe(true);
    expect(await queued()).toEqual([{ id: 'abc', title: 'A video' }]);
    stop();
  });

  it('appends nothing after the registration stopped, even for a lookup in flight', async () => {
    const gate = Promise.withResolvers<Response>();
    fetchMock.mockImplementation(() => gate.promise);
    const stop = takePhoneQueueRequests();
    const pending = registeredHandler()('abc', live());

    stop();
    gate.resolve(respondWith(POST));
    const add = await pending;

    expect(mockRegistered.stops).toBe(1);
    expect(add?.()).toBe(false);
    expect(await queued()).toEqual([]);
  });
});
