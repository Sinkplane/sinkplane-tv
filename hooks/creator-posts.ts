import { authenticatedFetch, type AssDass, type Video } from '@sinkplane/shared';

import {
  type CreatorPage,
  FEED_PAGE_SIZE,
  type FeedOffsets,
  type FeedRound,
} from '@/constants/subscription-feed';

export interface FeedRequest {
  readonly token: string;
  readonly sort: AssDass;
  readonly channelId: string | undefined;
}

interface PageRequest {
  readonly creatorId: string;
  readonly offset: number;
  readonly signal: AbortSignal;
}

function isVideo(value: unknown): value is Video {
  return (
    typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'string'
  );
}

function isVideoList(value: unknown): value is Video[] {
  return Array.isArray(value) && value.every(isVideo);
}

function creatorPostsPath(request: FeedRequest, page: PageRequest): string {
  const params = new URLSearchParams({
    id: page.creatorId,
    limit: String(FEED_PAGE_SIZE),
    fetchAfter: String(page.offset),
    search: '',
    sort: request.sort,
    hasVideo: 'false',
    hasAudio: 'false',
    hasPicture: 'false',
    hasText: 'false',
  });
  if (request.channelId !== undefined) {
    params.append('channel', request.channelId);
  }
  return `/api/v3/content/creator?${params.toString()}`;
}

async function fetchCreatorPage(request: FeedRequest, page: PageRequest): Promise<CreatorPage> {
  const response = await authenticatedFetch(creatorPostsPath(request, page), request.token, {
    signal: page.signal,
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Failed to fetch videos: ${String(response.status)} - ${detail}`);
  }
  const body: unknown = await response.json();
  if (!isVideoList(body)) {
    throw new Error('Failed to fetch videos: unexpected response');
  }
  return { creatorId: page.creatorId, offset: page.offset, videos: body };
}

export function fetchFeedRound(
  request: FeedRequest,
  offsets: FeedOffsets,
  signal: AbortSignal,
): Promise<FeedRound> {
  return Promise.all(
    Object.entries(offsets).map(([creatorId, offset]) =>
      fetchCreatorPage(request, { creatorId, offset, signal }),
    ),
  );
}
