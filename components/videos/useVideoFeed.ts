import { type AssDass, useGetVideoProgress, type Video } from '@sinkplane/shared';
import { useInfiniteQuery } from '@tanstack/react-query';

import type { PagedQuery } from '@/components/infinite-scroll';
import { feedVideos, firstOffsets, nextOffsets } from '@/constants/subscription-feed';
import { fetchFeedRound } from '@/hooks/creator-posts';

export interface VideoFeedSource {
  readonly token: string;
  readonly creatorIds: readonly string[];
  readonly channelId: string | undefined;
  readonly sort: AssDass;
}

export interface VideoFeed {
  readonly videos: readonly Video[];
  readonly progressMap: Readonly<Partial<Record<string, number>>>;
  readonly isLoading: boolean;
  readonly error: Error | null;
  readonly isFetchingNextPage: boolean;
  readonly query: PagedQuery;
}

export function useVideoFeed(source: VideoFeedSource): VideoFeed {
  const { token, creatorIds, channelId, sort } = source;
  const query = useInfiniteQuery({
    queryKey: ['subscription-feed', token, creatorIds, channelId ?? '', sort],
    queryFn: ({ pageParam, signal }) =>
      fetchFeedRound({ token, sort, channelId }, pageParam, signal),
    initialPageParam: firstOffsets(creatorIds),
    getNextPageParam: nextOffsets,
  });
  const videos = feedVideos(query.data?.pages ?? [], sort);
  const { data: progress = [] } = useGetVideoProgress(
    token,
    videos.map((video) => video.id),
  );
  return {
    videos,
    progressMap: Object.fromEntries(progress.map((entry) => [entry.id, entry.progress])),
    isLoading: query.isLoading,
    error: query.error,
    isFetchingNextPage: query.isFetchingNextPage,
    query,
  };
}
