import { Colors } from '@sinkplane/shared';

import { phoneAsks, waitForCompanion } from './helpers/companion-phone';
import { channelVideo, savedProgress } from './helpers/player-flows';
import { loadRuntime, type Runtime } from './helpers/runtime';

async function bootHome(rt: Runtime = loadRuntime()): Promise<Runtime> {
  rt.seedSession();
  await rt.renderApp();
  await rt.until(() => {
    expect(rt.screen.getByText('Main Channel Video 01')).toBeTruthy();
  });
  return rt;
}

async function addFromCard(rt: Runtime, videoId: string): Promise<void> {
  await rt.fireEvent(rt.screen.getByTestId(`video-card-${videoId}`), 'longPress');
  await rt.until(() => {
    expect(rt.screen.getByText('Add to Queue')).toBeTruthy();
  });
  await rt.fireEvent.press(rt.screen.getByText('Add to Queue'));
  await rt.until(() => {
    expect(rt.screen.queryByText('Add to Queue')).toBeNull();
  });
}

async function goBack(rt: Runtime): Promise<void> {
  await rt.act(async () => {
    rt.testRouter.back();
    await Promise.resolve();
  });
}

describe('E2E: video play queue', () => {
  it('hides the play queue button while empty and opens a focusable action menu on long press', async () => {
    const rt = await bootHome();
    const first = channelVideo(rt, 0);

    expect(rt.screen.queryByTestId('play-queue-button')).toBeNull();

    await rt.fireEvent(rt.screen.getByTestId(`video-card-${first.id}`), 'longPress');
    await rt.until(() => {
      expect(rt.screen.getByText('Add to Queue')).toBeTruthy();
    });
    expect(rt.screen.getByText('Play Now')).toBeTruthy();
    expect(rt.currentPathname()).toBe('/');

    const closeButton = rt.screen.getByTestId('modal-close-button');
    await rt.fireEvent(closeButton, 'focus');
    expect(closeButton).toHaveStyle({ backgroundColor: Colors.light.tint });
    expect(rt.screen.getByText('✕')).toHaveStyle({ color: '#FFFFFF' });
    await rt.fireEvent.press(closeButton);
    await rt.until(() => {
      expect(rt.screen.queryByText('Add to Queue')).toBeNull();
    });
    expect(rt.screen.queryByTestId('play-queue-button')).toBeNull();
  });

  it('adds and removes videos across card view, list view, and dark mode with position badges', async () => {
    const rt = loadRuntime();
    rt.secureStore.items.set('themeMode', JSON.stringify('dark'));
    await bootHome(rt);
    const first = channelVideo(rt, 0);
    const second = channelVideo(rt, 1);
    const third = channelVideo(rt, 2);

    await addFromCard(rt, first.id);
    await addFromCard(rt, second.id);

    expect(rt.screen.getByText('▶ Play Queue (2)')).toBeTruthy();
    expect(rt.screen.queryByTestId('queue-action-play-queue')).toBeNull();
    expect(rt.screen.getByTestId(`video-queue-badge-${first.id}`)).toHaveTextContent(/#1$/);
    expect(rt.screen.getByTestId(`video-queue-badge-${second.id}`)).toHaveTextContent(/#2$/);

    await rt.fireEvent.press(rt.screen.getByText('List View'));
    await rt.until(() => {
      expect(rt.screen.getByTestId(`video-list-item-${third.id}`)).toBeTruthy();
    });
    await rt.fireEvent(rt.screen.getByTestId(`video-list-item-${third.id}`), 'longPress');
    await rt.until(() => {
      expect(rt.screen.getByText('Add to Queue')).toBeTruthy();
    });
    await rt.fireEvent.press(rt.screen.getByText('Add to Queue'));

    expect(rt.screen.getByText('▶ Play Queue (3)')).toBeTruthy();
    expect(rt.screen.getByTestId(`video-queue-badge-${third.id}`)).toHaveTextContent(/#3$/);

    await rt.fireEvent(rt.screen.getByTestId(`video-list-item-${first.id}`), 'longPress');
    await rt.until(() => {
      expect(rt.screen.getByText('Remove from Queue (#1)')).toBeTruthy();
    });
    await rt.fireEvent.press(rt.screen.getByText('Remove from Queue (#1)'));

    expect(rt.screen.queryByText('Play Now')).toBeNull();
    expect(rt.screen.getByText('▶ Play Queue (2)')).toBeTruthy();
    expect(rt.screen.queryByTestId(`video-queue-badge-${first.id}`)).toBeNull();
    expect(rt.screen.getByTestId(`video-queue-badge-${second.id}`)).toHaveTextContent(/#1$/);
    expect(rt.screen.getByTestId(`video-queue-badge-${third.id}`)).toHaveTextContent(/#2$/);
  });

  it('auto-advances through the queue, falls back to Up Next, and does not re-enter queue mode on Replay', async () => {
    const rt = await bootHome();
    const first = channelVideo(rt, 0);
    const second = channelVideo(rt, 1);
    const third = channelVideo(rt, 2);

    await addFromCard(rt, first.id);
    await addFromCard(rt, second.id);

    await rt.act(async () => {
      await rt.fireEvent.press(rt.screen.getByTestId('play-queue-button'));
    });
    await rt.until(() => {
      expect(rt.currentPathname()).toBe(`/video/${first.id}`);
      expect(rt.videoDriver.mounted()).toBe(true);
    });

    await rt.videoDriver.fireLoad();
    await rt.videoDriver.fireProgress(45);
    await rt.videoDriver.fireEnd();

    await rt.until(() => {
      expect(rt.currentPathname()).toBe(`/video/${second.id}`);
      expect(rt.videoDriver.props().source).toMatchObject({ metadata: { title: second.title } });
    });
    expect(rt.stackRouteNames()).toEqual(['(tabs)', 'video/[id]']);
    expect(rt.screen.queryByText('Up Next')).toBeNull();
    await rt.until(() => {
      expect(savedProgress(rt)).toEqual([{ id: first.id, progress: 45 }]);
    });

    await rt.videoDriver.fireLoad();
    await rt.videoDriver.fireEnd();
    await rt.until(() => {
      expect(rt.screen.getByText('Up Next')).toBeTruthy();
      expect(rt.screen.getByTestId(`video-card-${third.id}`)).toBeTruthy();
    });

    await addFromCard(rt, third.id);
    await rt.act(async () => {
      await rt.fireEvent.press(rt.screen.getByText('Replay'));
    });
    await rt.videoDriver.fireEnd();
    await rt.until(() => {
      expect(rt.screen.getByText('Up Next')).toBeTruthy();
    });
    expect(rt.currentPathname()).toBe(`/video/${second.id}`);

    await goBack(rt);
    await rt.until(() => {
      expect(rt.currentPathname()).toBe('/');
    });
    expect(rt.screen.getByText('▶ Play Queue (1)')).toBeTruthy();
    expect(rt.screen.queryByTestId(`video-queue-badge-${first.id}`)).toBeNull();
    expect(rt.screen.queryByTestId(`video-queue-badge-${second.id}`)).toBeNull();
    expect(rt.screen.getByTestId(`video-queue-badge-${third.id}`)).toHaveTextContent(/#1$/);
  });

  it('keeps item #1 on back mid-queue and keeps the queue intact on manual Play Now', async () => {
    const rt = await bootHome();
    const first = channelVideo(rt, 0);
    const second = channelVideo(rt, 1);

    await addFromCard(rt, first.id);
    await addFromCard(rt, second.id);

    await rt.fireEvent(rt.screen.getByTestId(`video-card-${second.id}`), 'longPress');
    await rt.until(() => {
      expect(rt.screen.getByText('Play Now')).toBeTruthy();
    });
    await rt.act(async () => {
      await rt.fireEvent.press(rt.screen.getByText('Play Now'));
    });
    await rt.until(() => {
      expect(rt.currentPathname()).toBe(`/video/${second.id}`);
      expect(rt.videoDriver.mounted()).toBe(true);
    });

    await rt.videoDriver.fireLoad();
    await rt.videoDriver.fireEnd();
    await rt.until(() => {
      expect(rt.screen.getByText('Up Next')).toBeTruthy();
    });

    await goBack(rt);
    await rt.until(() => {
      expect(rt.screen.getByText('▶ Play Queue (2)')).toBeTruthy();
    });
    expect(rt.screen.queryByText('Play Now')).toBeNull();

    await rt.act(async () => {
      await rt.fireEvent.press(rt.screen.getByTestId('play-queue-button'));
    });
    await rt.until(() => {
      expect(rt.currentPathname()).toBe(`/video/${first.id}`);
      expect(rt.videoDriver.mounted()).toBe(true);
    });
    await rt.videoDriver.fireLoad();
    await rt.videoDriver.fireProgress(22);

    await goBack(rt);
    await rt.until(() => {
      expect(rt.screen.getByText('▶ Play Queue (2)')).toBeTruthy();
    });
    expect(rt.screen.getByTestId(`video-queue-badge-${first.id}`)).toHaveTextContent(/#1$/);
  });

  it('manages, removes, starts, and clears items from the queue manager modal', async () => {
    const rt = await bootHome();
    const first = channelVideo(rt, 0);
    const second = channelVideo(rt, 1);

    await addFromCard(rt, first.id);
    await addFromCard(rt, second.id);

    await rt.fireEvent(rt.screen.getByTestId('play-queue-button'), 'longPress');
    await rt.until(() => {
      expect(rt.screen.getByText(`Remove #1 · ${first.title}`)).toBeTruthy();
    });

    await rt.fireEvent.press(rt.screen.getByText(`Remove #1 · ${first.title}`));
    expect(rt.screen.getByText(`Remove #1 · ${second.title}`)).toBeTruthy();

    await rt.fireEvent.press(rt.screen.getByText(`Remove #1 · ${second.title}`));
    await rt.until(() => {
      expect(rt.screen.queryByTestId('play-queue-button')).toBeNull();
    });
    expect(rt.screen.queryByText('Clear Queue')).toBeNull();

    await addFromCard(rt, first.id);
    await addFromCard(rt, second.id);
    await rt.fireEvent(rt.screen.getByTestId('play-queue-button'), 'longPress');
    await rt.until(() => {
      expect(rt.screen.getByText('Clear Queue')).toBeTruthy();
    });
    await rt.fireEvent.press(rt.screen.getByText('Clear Queue'));
    await rt.until(() => {
      expect(rt.screen.queryByTestId('play-queue-button')).toBeNull();
    });

    await addFromCard(rt, second.id);
    await rt.fireEvent(rt.screen.getByTestId('play-queue-button'), 'longPress');
    await rt.until(() => {
      expect(rt.screen.getByTestId('queue-action-play-queue')).toBeTruthy();
    });
    await rt.fireEvent.press(rt.screen.getByTestId('modal-close-button'));
    await rt.until(() => {
      expect(rt.screen.queryByTestId('queue-action-play-queue')).toBeNull();
    });

    await rt.fireEvent(rt.screen.getByTestId('play-queue-button'), 'longPress');
    await rt.until(() => {
      expect(rt.screen.getByTestId('queue-action-play-queue')).toBeTruthy();
    });
    await rt.act(async () => {
      await rt.fireEvent.press(rt.screen.getByTestId('queue-action-play-queue'));
    });
    await rt.until(() => {
      expect(rt.currentPathname()).toBe(`/video/${second.id}`);
    });
    await goBack(rt);
    await rt.until(() => {
      expect(rt.screen.getByTestId('play-queue-button')).toBeTruthy();
    });
    expect(rt.screen.queryByTestId('queue-action-play-queue')).toBeNull();
  });

  it('queues from History cards, exits queue mode on companion play, and clears on logout', async () => {
    const rt = loadRuntime();
    const first = channelVideo(rt, 0);
    const second = channelVideo(rt, 1);
    const third = channelVideo(rt, 2);
    rt.api.seedHistoryEntry(first, 60, '2026-01-11T12:00:00.000Z');
    rt.api.seedHistoryEntry(second, 120, '2026-01-10T12:00:00.000Z');
    await bootHome(rt);
    await waitForCompanion(rt);

    await rt.fireEvent.press(rt.screen.getByText('History'));
    await rt.until(() => {
      expect(rt.screen.getByText('Watch History')).toBeTruthy();
      expect(rt.screen.getByTestId(`video-card-${first.id}`)).toBeTruthy();
    });
    expect(rt.screen.queryByTestId('play-queue-button')).toBeNull();

    await addFromCard(rt, first.id);
    await addFromCard(rt, second.id);
    expect(rt.screen.getByText('▶ Play Queue (2)')).toBeTruthy();
    expect(rt.screen.getByTestId(`video-queue-badge-${first.id}`)).toHaveTextContent(/#1$/);
    expect(rt.screen.getByTestId(`video-queue-badge-${second.id}`)).toHaveTextContent(/#2$/);

    await rt.act(async () => {
      await rt.fireEvent.press(rt.screen.getByTestId('play-queue-button'));
    });
    await rt.until(() => {
      expect(rt.currentPathname()).toBe(`/video/${first.id}`);
    });

    await expect(phoneAsks(rt, { type: 'play', postId: third.id })).resolves.toEqual({
      v: 1,
      type: 'ok',
    });
    await rt.until(() => {
      expect(rt.currentPathname()).toBe(`/video/${third.id}`);
      expect(rt.videoDriver.mounted()).toBe(true);
    });
    await rt.videoDriver.fireLoad();
    await rt.videoDriver.fireEnd();
    await rt.until(() => {
      expect(rt.screen.getByText('Up Next')).toBeTruthy();
    });

    await goBack(rt);
    await rt.until(() => {
      expect(rt.screen.getByText('▶ Play Queue (2)')).toBeTruthy();
    });

    await rt.fireEvent.press(rt.screen.getByTestId('profile-avatar-button'));
    await rt.until(() => {
      expect(rt.screen.getByText('Logout')).toBeTruthy();
    });
    await rt.fireEvent.press(rt.screen.getByText('Logout'));
    await rt.until(() => {
      expect(rt.screen.getByText('Sign In to Floatplane')).toBeTruthy();
    });

    rt.api.approveDeviceLogin();
    await rt.advanceTime(1000);
    await rt.until(() => {
      expect(rt.screen.getByText('Main Channel Video 01')).toBeTruthy();
    });
    expect(rt.screen.queryByTestId('play-queue-button')).toBeNull();
    expect(rt.screen.queryByTestId(`video-queue-badge-${first.id}`)).toBeNull();
  });
});
