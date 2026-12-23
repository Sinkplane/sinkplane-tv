import { AssDass, type Video } from '@sinkplane/shared';

import { makeVideo } from '@/__tests__/e2e/helpers/fixture-videos';
import { techCreator, techMainChannel } from '@/__tests__/e2e/helpers/fixture-world';
import {
  type CreatorPage,
  FEED_PAGE_SIZE,
  feedVideos,
  firstOffsets,
  nextOffsets,
} from '@/constants/subscription-feed';

const HOUR = 3_600_000;
const EPOCH = Date.UTC(2026, 0, 1);

const post = (id: string, hour: number | null): Video => ({
  ...makeVideo({ id, channelId: techMainChannel.id, creator: techCreator, index: 0 }),
  releaseDate: hour === null ? null : new Date(EPOCH + hour * HOUR).toISOString(),
});

const posts = (prefix: string, hours: readonly number[]): Video[] =>
  hours.map((hour, index) => post(`${prefix}${String(index + 1)}`, hour));

const everyHourFrom = (newest: number, count = FEED_PAGE_SIZE, step = 1): number[] =>
  Array.from({ length: count }, (_, index) => newest - index * step);

const page = (creatorId: string, videos: readonly Video[], offset = 0): CreatorPage => ({
  creatorId,
  offset,
  videos,
});

const ids = (videos: readonly Video[]): string[] => videos.map((video) => video.id);

describe('firstOffsets', () => {
  it('starts every creator at the first post', () => {
    expect(firstOffsets(['tech', 'gaming'])).toEqual({ tech: 0, gaming: 0 });
  });
});

describe('nextOffsets', () => {
  it('continues each creator whose page came back full from after that page', () => {
    const round = [
      page('tech', posts('t', everyHourFrom(100)), 20),
      page('gaming', posts('g', everyHourFrom(100, FEED_PAGE_SIZE - 1))),
    ];

    expect(nextOffsets(round)).toEqual({ tech: 40 });
  });

  it('ends the feed once every creator ran out of posts', () => {
    expect(nextOffsets([page('tech', posts('t', [3, 2])), page('gaming', [])])).toBeUndefined();
  });
});

describe('feedVideos', () => {
  it('is empty before anything loads', () => {
    expect(feedVideos([], AssDass.DESC)).toEqual([]);
  });

  it('merges every creator newest first', () => {
    const round = [page('tech', posts('t', [9, 5, 1])), page('gaming', posts('g', [8, 6]))];

    expect(ids(feedVideos([round], AssDass.DESC))).toEqual(['t1', 'g1', 'g2', 't2', 't3']);
  });

  it('merges every creator oldest first', () => {
    const round = [page('tech', posts('t', [1, 5, 9])), page('gaming', posts('g', [6, 8]))];

    expect(ids(feedVideos([round], AssDass.ASC))).toEqual(['t1', 't2', 'g1', 'g2', 't3']);
  });

  it('keeps the order posts were loaded in when they share a release time', () => {
    const round = [page('tech', posts('t', [4])), page('gaming', posts('g', [4]))];

    expect(ids(feedVideos([round], AssDass.DESC))).toEqual(['t1', 'g1']);
  });

  it('lists posts without a release date as the oldest', () => {
    const round = [page('tech', [post('undated', null), post('dated', 1)])];

    expect(ids(feedVideos([round], AssDass.DESC))).toEqual(['dated', 'undated']);
    expect(ids(feedVideos([round], AssDass.ASC))).toEqual(['undated', 'dated']);
  });

  it('shows a post once even when a later page repeats it', () => {
    const first = [page('tech', posts('t', [9, 8]))];
    const second = [page('tech', [post('t2', 8), post('t3', 7)], 2)];

    expect(ids(feedVideos([first, second], AssDass.DESC))).toEqual(['t1', 't2', 't3']);
  });

  it('holds back posts older than the newest last post of a creator with more pages', () => {
    const tech = posts('t', everyHourFrom(100));
    const gaming = posts('g', everyHourFrom(100, FEED_PAGE_SIZE, 2));
    const visible = feedVideos([[page('tech', tech), page('gaming', gaming)]], AssDass.DESC);

    expect(visible).toHaveLength(FEED_PAGE_SIZE + 10);
    expect(ids(visible)).toContain('g10');
    expect(ids(visible)).not.toContain('g11');
  });

  it('holds back posts newer than the oldest last post of a creator with more pages', () => {
    const tech = posts('t', everyHourFrom(100, FEED_PAGE_SIZE, -1));
    const gaming = posts('g', everyHourFrom(100, FEED_PAGE_SIZE, -2));
    const visible = feedVideos([[page('tech', tech), page('gaming', gaming)]], AssDass.ASC);

    expect(ids(visible)).toContain('g10');
    expect(ids(visible)).not.toContain('g11');
  });

  it('only waits on creators that still had more posts in the latest round', () => {
    const first = [page('tech', posts('t', everyHourFrom(100)))];
    const second = [page('tech', posts('u', [10]), FEED_PAGE_SIZE)];

    expect(feedVideos([first, second], AssDass.DESC)).toHaveLength(FEED_PAGE_SIZE + 1);
  });
});
