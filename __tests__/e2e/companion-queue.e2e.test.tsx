import { phoneAsks, waitForCompanion } from './helpers/companion-phone';
import { channelVideo } from './helpers/player-flows';
import { loadRuntime, type Runtime } from './helpers/runtime';

const OK = { v: 1, type: 'ok' };
const UNAVAILABLE = { v: 1, type: 'error', code: 'unavailable' };

async function bootSignedIn(rt: Runtime): Promise<void> {
  rt.seedSession();
  await rt.renderApp();
  await rt.until(() => {
    expect(rt.screen.getByText('Main Channel Video 01')).toBeTruthy();
  });
  await waitForCompanion(rt);
}

describe('E2E: phone adds to the play queue', () => {
  let rt: Runtime;

  beforeEach(() => {
    rt = loadRuntime();
  });

  it('lists the queue feature in the status reply', async () => {
    await bootSignedIn(rt);

    await expect(phoneAsks(rt, { type: 'status' })).resolves.toMatchObject({
      type: 'status',
      signedIn: true,
      features: ['queue'],
    });
  });

  it('queues a video without playing it, and shows it on the toolbar and the card', async () => {
    await bootSignedIn(rt);
    const first = channelVideo(rt, 0);
    expect(rt.screen.queryByTestId('play-queue-button')).toBeNull();

    await expect(phoneAsks(rt, { type: 'queue', postId: first.id })).resolves.toEqual(OK);

    await rt.until(() => {
      expect(rt.screen.getByText('▶ Play Queue (1)')).toBeTruthy();
    });
    expect(rt.screen.getByTestId(`video-queue-badge-${first.id}`)).toHaveTextContent(/#1$/);
    expect(rt.currentPathname()).toBe('/');
  });

  it('keeps one entry when the same post is queued again, and appends another', async () => {
    await bootSignedIn(rt);
    const first = channelVideo(rt, 0);
    const second = channelVideo(rt, 1);

    await expect(phoneAsks(rt, { type: 'queue', postId: first.id })).resolves.toEqual(OK);
    await expect(phoneAsks(rt, { type: 'queue', postId: first.id })).resolves.toEqual(OK);
    await rt.until(() => {
      expect(rt.screen.getByText('▶ Play Queue (1)')).toBeTruthy();
    });

    await expect(phoneAsks(rt, { type: 'queue', postId: second.id })).resolves.toEqual(OK);
    await rt.until(() => {
      expect(rt.screen.getByText('▶ Play Queue (2)')).toBeTruthy();
    });
    expect(rt.screen.getByTestId(`video-queue-badge-${second.id}`)).toHaveTextContent(/#2$/);
  });

  it('answers unavailable for an unknown post and leaves the queue alone', async () => {
    await bootSignedIn(rt);

    await expect(phoneAsks(rt, { type: 'queue', postId: 'no-such-post' })).resolves.toEqual(
      UNAVAILABLE,
    );

    expect(rt.screen.queryByTestId('play-queue-button')).toBeNull();
  });

  it('refuses to queue while signed out', async () => {
    await rt.renderApp();
    await rt.until(() => {
      expect(rt.screen.getByText('FPQD-1001')).toBeTruthy();
    });
    await waitForCompanion(rt);

    await expect(phoneAsks(rt, { type: 'queue', postId: 'abc123' })).resolves.toEqual({
      v: 1,
      type: 'error',
      code: 'signed-out',
    });
  });
});
