import { AssDass, type Video } from '@sinkplane/shared';

export const FEED_PAGE_SIZE = 20;

export interface CreatorPage {
  readonly creatorId: string;
  readonly offset: number;
  readonly videos: readonly Video[];
}

export type FeedRound = readonly CreatorPage[];

export type FeedOffsets = Readonly<Record<string, number>>;

type Compare = (a: Video, b: Video) => number;

const hasMore = (page: CreatorPage): boolean => page.videos.length >= FEED_PAGE_SIZE;

export function firstOffsets(creatorIds: readonly string[]): FeedOffsets {
  return Object.fromEntries(creatorIds.map((creatorId) => [creatorId, 0]));
}

export function nextOffsets(round: FeedRound): FeedOffsets | undefined {
  const open = round.filter(hasMore);
  if (open.length === 0) {
    return undefined;
  }
  return Object.fromEntries(open.map((page) => [page.creatorId, page.offset + page.videos.length]));
}

function releaseTime(video: Video): number {
  const time = Date.parse(video.releaseDate ?? '');
  return Number.isNaN(time) ? 0 : time;
}

function compareRelease(sort: AssDass): Compare {
  const direction = sort === AssDass.ASC ? 1 : -1;
  return (a, b) => direction * (releaseTime(a) - releaseTime(b));
}

function uniqueById(videos: readonly Video[]): Video[] {
  return [...new Map(videos.map((video) => [video.id, video] as const)).values()];
}

function unloadedBoundary(round: FeedRound, compare: Compare): Video | undefined {
  const lastLoaded = round.filter(hasMore).flatMap((page) => page.videos.slice(-1));
  lastLoaded.sort(compare);
  return lastLoaded[0];
}

export function feedVideos(rounds: readonly FeedRound[], sort: AssDass): Video[] {
  const compare = compareRelease(sort);
  const loaded = uniqueById(rounds.flat().flatMap((page) => page.videos)).sort(compare);
  const boundary = unloadedBoundary(rounds.at(-1) ?? [], compare);
  if (boundary === undefined) {
    return loaded;
  }
  return loaded.filter((video) => compare(video, boundary) <= 0);
}
