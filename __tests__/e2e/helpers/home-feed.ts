import type { Video } from '@sinkplane/shared';

import { loadRuntime, type Runtime } from './runtime';

export const channelVideo = (rt: Runtime, index: number, channelId = 'ch-tech-main'): Video => {
  const video = rt.api.videosByChannel.get(channelId)?.[index];
  if (video === undefined) {
    throw new Error(`No fixture video ${String(index)} in ${channelId}`);
  }
  return video;
};

export const videoId = (rt: Runtime, index: number, channelId = 'ch-tech-main'): string =>
  channelVideo(rt, index, channelId).id;

export async function bootHome(rt: Runtime = loadRuntime()): Promise<Runtime> {
  rt.seedSession();
  await rt.renderApp();
  await rt.until(() => {
    expect(rt.screen.getByText('Main Channel Video 01')).toBeTruthy();
  });
  return rt;
}

export async function openProfileMenu(rt: Runtime): Promise<void> {
  await rt.fireEvent.press(rt.screen.getByTestId('profile-avatar-button'));
  await rt.until(() => {
    expect(rt.screen.getByText('Switch Subscription')).toBeTruthy();
  });
}

export async function pickSubscription(rt: Runtime, title: string): Promise<void> {
  await openProfileMenu(rt);
  await rt.fireEvent.press(rt.screen.getByText(title));
  await rt.until(() => {
    expect(rt.screen.queryByText('Switch Subscription')).toBeNull();
  });
}

export async function bootCreatorHome(rt: Runtime = loadRuntime()): Promise<Runtime> {
  await bootHome(rt);
  await pickSubscription(rt, 'Tech Channel');
  await rt.until(() => {
    expect(rt.screen.getByText('Main Channel Video 20')).toBeTruthy();
  });
  expect(rt.screen.getByText('Main Channel Videos')).toBeTruthy();
  return rt;
}

export const scrollTo = async (rt: Runtime, offsetY: number): Promise<void> => {
  await rt.fireEvent.scroll(rt.screen.getByTestId('parallax-scroll-view'), {
    nativeEvent: {
      contentOffset: { y: offsetY, x: 0 },
      contentSize: { height: 6000, width: 1920 },
      layoutMeasurement: { height: 1080, width: 1920 },
    },
  });
};

export const cardIdsOnScreen = (rt: Runtime): string[] =>
  rt.screen
    .queryAllByTestId(/^video-card-/)
    .map((card) => String(card.props['testID']).replace('video-card-', ''));
