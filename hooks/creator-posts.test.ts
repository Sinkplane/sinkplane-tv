import { AssDass, authenticatedFetch } from '@sinkplane/shared';

import { makeVideo } from '@/__tests__/e2e/helpers/fixture-videos';
import { techCreator, techMainChannel } from '@/__tests__/e2e/helpers/fixture-world';
import { fetchFeedRound, type FeedRequest } from '@/hooks/creator-posts';

jest.mock('@sinkplane/shared', () => ({
  ...jest.requireActual<object>('@sinkplane/shared'),
  authenticatedFetch: jest.fn(),
}));

const fetchMock = jest.mocked(authenticatedFetch);
const signal = new AbortController().signal;
const REQUEST: FeedRequest = { token: 'token-1', sort: AssDass.DESC, channelId: undefined };
const VIDEO = makeVideo({
  id: 'v1',
  channelId: techMainChannel.id,
  creator: techCreator,
  index: 0,
});

const respondWith = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status });

const requestedParams = (call: number): URLSearchParams => {
  const url = fetchMock.mock.calls[call]?.[0] ?? '';
  expect(url.startsWith('/api/v3/content/creator?')).toBe(true);
  return new URL(url, 'https://floatplane.test').searchParams;
};

describe('fetchFeedRound', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('asks each creator for a page from its own offset', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(respondWith([VIDEO])));

    const round = await fetchFeedRound(REQUEST, { tech: 0, gaming: 20 }, signal);

    expect(round).toEqual([
      { creatorId: 'tech', offset: 0, videos: [VIDEO] },
      { creatorId: 'gaming', offset: 20, videos: [VIDEO] },
    ]);
    expect(Object.fromEntries(requestedParams(1))).toEqual({
      id: 'gaming',
      limit: '20',
      fetchAfter: '20',
      search: '',
      sort: 'DESC',
      hasVideo: 'false',
      hasAudio: 'false',
      hasPicture: 'false',
      hasText: 'false',
    });
    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), 'token-1', { signal });
  });

  it('narrows the page to one channel when given', async () => {
    fetchMock.mockResolvedValue(respondWith([]));

    await fetchFeedRound({ ...REQUEST, channelId: 'ch-1', sort: AssDass.ASC }, { tech: 0 }, signal);

    expect(requestedParams(0).get('channel')).toBe('ch-1');
    expect(requestedParams(0).get('sort')).toBe('ASC');
  });

  it('fails with the status and body when Floatplane refuses', async () => {
    fetchMock.mockResolvedValue(new Response('nope', { status: 503 }));

    await expect(fetchFeedRound(REQUEST, { tech: 0 }, signal)).rejects.toThrow(
      'Failed to fetch videos: 503 - nope',
    );
  });

  it.each([
    ['an object', { id: 'v1' }],
    ['a list with a post missing its id', [{ title: 'untitled' }]],
    ['a list with a null entry', [null]],
    ['a list with a numeric id', [{ id: 1 }]],
  ])('fails when the response is %s', async (_label, body) => {
    fetchMock.mockResolvedValue(respondWith(body));

    await expect(fetchFeedRound(REQUEST, { tech: 0 }, signal)).rejects.toThrow(
      'Failed to fetch videos: unexpected response',
    );
  });
});
