import type { Creator } from '@sinkplane/shared/types/creator-list.interface';

import {
  bootHome,
  pickSubscription,
  cardIdsOnScreen,
  scrollTo,
  videoId,
} from './helpers/home-feed';
import { loadRuntime, type Runtime } from './helpers/runtime';

const feedRequests = (rt: Runtime) => rt.api.requestsTo('/api/v3/content/creator');

const byName = (a: string, b: string): number => a.localeCompare(b);

const creatorIdsOf = (requests: ReturnType<typeof feedRequests>): string[] =>
  requests.map((req) => req.params.get('id') ?? '').sort(byName);

const requestedCreators = (rt: Runtime, fetchAfter: string): string[] =>
  creatorIdsOf(feedRequests(rt).filter((req) => req.params.get('fetchAfter') === fetchAfter));

const fixtureCreator = (rt: Runtime, id: string): Creator => {
  const creator = rt.api.creators.find((candidate) => candidate.id === id);
  if (creator === undefined) {
    throw new Error(`No fixture creator ${id}`);
  }
  return creator;
};

describe('E2E: All Subscriptions feed', () => {
  it("opens on every subscription's newest posts, merged by release date", async () => {
    const rt = await bootHome();

    expect(rt.screen.getByText('All Subscriptions')).toBeTruthy();
    expect(rt.screen.queryByText('Change Channel')).toBeNull();
    expect(cardIdsOnScreen(rt).slice(0, 4)).toEqual([
      videoId(rt, 0),
      videoId(rt, 0, 'ch-tech-side'),
      videoId(rt, 0, 'ch-gaming-main'),
      videoId(rt, 0, 'ch-gaming-side'),
    ]);
    expect(rt.screen.getAllByText('Bonus Channel').length).toBeGreaterThan(0);
    expect(requestedCreators(rt, '0')).toEqual(['creator-gaming', 'creator-tech']);
    expect(feedRequests(rt).every((req) => req.params.get('channel') === null)).toBe(true);
  });

  it('continues every subscription from where it left off when scrolling', async () => {
    const rt = await bootHome();

    await scrollTo(rt, 5000);

    await rt.until(() => {
      expect(rt.screen.getByText('Main Channel Video 20')).toBeTruthy();
    });
    expect(requestedCreators(rt, '20')).toEqual(['creator-gaming', 'creator-tech']);
  });

  it('only asks subscriptions that have more posts for the next page', async () => {
    const rt = loadRuntime();
    const gaming = fixtureCreator(rt, 'creator-gaming');
    rt.api.registerChannelVideos(gaming, 'ch-gaming-main', 5);
    rt.api.registerChannelVideos(gaming, 'ch-gaming-side', 0);
    await bootHome(rt);
    expect(rt.screen.getByText('Gaming Main Video 05')).toBeTruthy();

    await scrollTo(rt, 5000);

    await rt.until(() => {
      expect(rt.screen.getByText('Main Channel Video 20')).toBeTruthy();
    });
    expect(requestedCreators(rt, '20')).toEqual(['creator-tech']);
  });

  it("holds back a subscription's older posts until the others have caught up", async () => {
    const rt = loadRuntime();
    rt.api.registerChannelVideos(fixtureCreator(rt, 'creator-gaming'), 'ch-gaming-side', 0);
    await bootHome(rt);
    expect(rt.screen.getByText('Gaming Main Video 10')).toBeTruthy();
    expect(rt.screen.queryByText('Gaming Main Video 11')).toBeNull();

    await scrollTo(rt, 5000);

    await rt.until(() => {
      expect(rt.screen.getByText('Gaming Main Video 11')).toBeTruthy();
    });
    expect(rt.screen.queryByText('Gaming Main Video 21')).toBeNull();
    const cards = cardIdsOnScreen(rt);
    const heldBack = cards.indexOf(videoId(rt, 10, 'ch-gaming-main'));
    expect(cards.indexOf(videoId(rt, 9))).toBeLessThan(heldBack);
    expect(heldBack).toBeLessThan(cards.indexOf(videoId(rt, 11)));
  });

  it("lists every subscription's oldest posts first when sorted oldest first", async () => {
    const rt = await bootHome();

    await rt.fireEvent.press(rt.screen.getByText('Newest Videos'));

    await rt.until(() => {
      expect(rt.screen.getByText('Main Channel Video 26')).toBeTruthy();
    });
    expect(new Set(cardIdsOnScreen(rt).slice(0, 4))).toEqual(
      new Set([
        videoId(rt, 25),
        videoId(rt, 25, 'ch-tech-side'),
        videoId(rt, 25, 'ch-gaming-main'),
        videoId(rt, 25, 'ch-gaming-side'),
      ]),
    );
    const ascending = feedRequests(rt).filter((req) => req.params.get('sort') === 'ASC');
    expect(creatorIdsOf(ascending)).toEqual(['creator-gaming', 'creator-tech']);
  });

  it('switches between one subscription and all of them from the profile menu', async () => {
    const rt = await bootHome();

    await pickSubscription(rt, 'Tech Channel');
    await rt.until(() => {
      expect(rt.screen.getByText('Main Channel Videos')).toBeTruthy();
    });
    expect(rt.screen.getByText('Change Channel')).toBeTruthy();

    await pickSubscription(rt, 'All Subscriptions');
    await rt.until(() => {
      expect(rt.screen.getByText('All Subscriptions')).toBeTruthy();
    });
    expect(rt.screen.queryByText('Change Channel')).toBeNull();
  });

  it('shows the not-subscribed message for a picked subscription without channels', async () => {
    const rt = loadRuntime();
    rt.api.creators = rt.api.creators.map((creator) =>
      creator.id === 'creator-tech' ? { ...creator, channels: [] } : creator,
    );
    rt.seedSession();
    await rt.renderApp();
    await rt.until(() => {
      expect(rt.screen.getByText('Gaming Main Video 01')).toBeTruthy();
    });

    await pickSubscription(rt, 'Tech Channel');

    await rt.until(() => {
      expect(rt.screen.getByText('You are not subscribed to any creators')).toBeTruthy();
    });
  });

  it('renders posts without a thumbnail in both card and list views', async () => {
    const rt = loadRuntime();
    const first = rt.api.videosByChannel.get('ch-gaming-main')?.[0];
    if (first !== undefined) {
      Reflect.deleteProperty(first, 'thumbnail');
    }
    rt.seedSession();
    await rt.renderApp();

    await rt.until(() => {
      expect(rt.screen.getByText('Gaming Main Video 01')).toBeTruthy();
    });

    await rt.fireEvent.press(rt.screen.getByText('List View'));
    await rt.until(() => {
      expect(
        rt.screen.getByTestId(`video-list-item-${videoId(rt, 0, 'ch-gaming-main')}`),
      ).toBeTruthy();
    });
  });
});
