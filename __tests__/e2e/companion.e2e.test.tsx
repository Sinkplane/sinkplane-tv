import type * as ReactNative from 'react-native';

import {
  listeningServer,
  phoneAsks,
  phoneSends,
  requestLine,
  waitForCompanion,
} from './helpers/companion-phone';
import { channelVideo } from './helpers/player-flows';
import { loadRuntime, type Runtime } from './helpers/runtime';

const TV_NAME = 'Sinkplane Test TV';
const FIRST_UUID = '00000000-0000-4000-8000-000000000001';
const DEVICE_CODE_SECONDS = 600;
const OVERSIZE_LENGTH = 5000;

const signedOutStatus = (userCode: string, expiresInSeconds: number): unknown => ({
  v: 1,
  type: 'status',
  name: TV_NAME,
  signedIn: false,
  signIn: { userCode, expiresInSeconds },
  features: ['queue'],
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const signInOf = (reply: unknown): Record<string, unknown> => {
  const signIn = isRecord(reply) ? reply['signIn'] : undefined;
  return isRecord(signIn) ? signIn : {};
};

const expiresIn = (reply: unknown): number => Number(signInOf(reply)['expiresInSeconds']);

const userCodeOf = (reply: unknown): string => String(signInOf(reply)['userCode']);

async function bootSignedIn(rt: Runtime): Promise<void> {
  rt.seedSession();
  await rt.renderApp();
  await rt.until(() => {
    expect(rt.screen.getByText('Main Channel Video 01')).toBeTruthy();
  });
  await waitForCompanion(rt);
}

async function bootSignedOut(rt: Runtime): Promise<void> {
  await rt.renderApp();
  await rt.until(() => {
    expect(rt.screen.getByText('FPQD-1001')).toBeTruthy();
  });
  await waitForCompanion(rt);
}

describe('E2E: phone companion (Bonjour + TCP)', () => {
  let rt: Runtime;

  beforeEach(() => {
    rt = loadRuntime();
  });

  it('advertises the TV on the network with its name, id and protocol version', async () => {
    await bootSignedOut(rt);

    expect(rt.zeroconf.published).toEqual([
      {
        type: 'sinkplane',
        protocol: 'tcp',
        domain: 'local.',
        name: TV_NAME,
        port: 52817,
        txt: { v: '1', id: FIRST_UUID },
      },
    ]);
    expect(rt.secureStore.items.get('sinkplane.companion.id')).toBe(FIRST_UUID);
    expect(rt.tcp.servers[0]?.host).toBe('0.0.0.0');
  });

  it('shares the code on screen while signed out, then reports the sign-in', async () => {
    await bootSignedOut(rt);

    const status = await phoneAsks(rt, { type: 'status' });
    expect(status).toEqual(signedOutStatus('FPQD-1001', expiresIn(status)));
    expect(expiresIn(status)).toBeGreaterThan(DEVICE_CODE_SECONDS - 10);
    expect(expiresIn(status)).toBeLessThanOrEqual(DEVICE_CODE_SECONDS);

    rt.api.approveDeviceLogin();
    await rt.advanceTime(1000);
    await rt.until(() => {
      expect(rt.screen.getByText('Main Channel Video 01')).toBeTruthy();
    });

    await expect(phoneAsks(rt, { type: 'status' })).resolves.toEqual({
      v: 1,
      type: 'status',
      name: TV_NAME,
      signedIn: true,
      signIn: null,
      features: ['queue'],
    });
  });

  it('shares the new code once the old one expires and the flow restarts', async () => {
    rt.api.deviceExpiresInSeconds = 3;
    await bootSignedOut(rt);

    await rt.advanceTime(3000);
    await rt.until(() => {
      expect(rt.screen.getByText('Login code expired. Please try again.')).toBeTruthy();
    });
    await expect(phoneAsks(rt, { type: 'status' })).resolves.toEqual({
      v: 1,
      type: 'status',
      name: TV_NAME,
      signedIn: false,
      signIn: null,
      features: ['queue'],
    });

    await rt.advanceTime(2100);
    await rt.until(() => {
      expect(rt.screen.getByText('FPQD-1002')).toBeTruthy();
    });
    const status = await phoneAsks(rt, { type: 'status' });
    expect(status).toEqual(signedOutStatus('FPQD-1002', expiresIn(status)));
  });

  it('shares the code the phone sees from the moment the sign-in screen shows, and a fresh one after Get New Code', async () => {
    await bootSignedOut(rt);

    const first = await phoneAsks(rt, { type: 'status' });
    expect(first).toEqual(signedOutStatus('FPQD-1001', expiresIn(first)));
    expect(rt.screen.getByText('FPQD-1001')).toBeTruthy();

    await rt.fireEvent.press(rt.screen.getByText('Get New Code'));
    await rt.until(() => {
      expect(rt.screen.getByText('FPQD-1002')).toBeTruthy();
    });
    expect(rt.api.deviceAuthCalls).toBe(2);

    const second = await phoneAsks(rt, { type: 'status' });
    expect(second).toEqual(signedOutStatus('FPQD-1002', expiresIn(second)));
  });

  it('plays a video from the phone, replacing a video it already played', async () => {
    await bootSignedIn(rt);
    const first = channelVideo(rt, 0);
    const second = channelVideo(rt, 1);

    await expect(phoneAsks(rt, { type: 'play', postId: first.id })).resolves.toEqual({
      v: 1,
      type: 'ok',
    });
    await rt.until(() => {
      expect(rt.currentPathname()).toBe(`/video/${first.id}`);
    });

    await expect(phoneAsks(rt, { type: 'play', postId: second.id })).resolves.toEqual({
      v: 1,
      type: 'ok',
    });
    await rt.until(() => {
      expect(rt.currentPathname()).toBe(`/video/${second.id}`);
    });

    expect(rt.stackRouteNames()).toEqual(['(tabs)', 'video/[id]']);
  });

  it('accepts no credentials from the network', async () => {
    await bootSignedOut(rt);

    const login = await phoneSends(
      rt,
      requestLine({ type: 'login', token: 'stolen-token', user: { id: 'attacker' } }),
    );

    expect(login.replies()).toEqual([{ v: 1, type: 'error', code: 'bad-request' }]);
    expect(rt.secureStore.items.has('fptoken')).toBe(false);
    expect(rt.screen.getByText('Sign In to Floatplane')).toBeTruthy();
  });

  it('refuses to play while signed out', async () => {
    await bootSignedOut(rt);

    await expect(phoneAsks(rt, { type: 'play', postId: 'abc123' })).resolves.toEqual({
      v: 1,
      type: 'error',
      code: 'signed-out',
    });
    expect(rt.screen.getByText('FPQD-1001')).toBeTruthy();
  });

  it('answers bad and oversize requests and keeps serving', async () => {
    await bootSignedOut(rt);

    const garbage = await phoneSends(rt, 'not json\n');
    expect(garbage.replies()).toEqual([{ v: 1, type: 'error', code: 'bad-request' }]);

    const badPost = await phoneSends(rt, requestLine({ type: 'play', postId: '../sign-in' }));
    expect(badPost.replies()).toEqual([{ v: 1, type: 'error', code: 'bad-request' }]);

    const oversize = await phoneSends(rt, 'x'.repeat(OVERSIZE_LENGTH));
    expect(oversize.replies()).toEqual([{ v: 1, type: 'error', code: 'bad-request' }]);
    expect(oversize.ended).toBe(true);

    const future = await phoneSends(rt, requestLine({ type: 'status' }, 2));
    expect(future.replies()).toEqual([{ v: 1, type: 'error', code: 'unsupported-version' }]);

    const status = await phoneAsks(rt, { type: 'status' });
    expect(status).toEqual(signedOutStatus('FPQD-1001', expiresIn(status)));
  });

  it('keeps one server across sign-out and shares the new code', async () => {
    await bootSignedIn(rt);

    await rt.fireEvent.press(rt.screen.getByTestId('profile-avatar-button'));
    await rt.until(() => {
      expect(rt.screen.getByText('Logout')).toBeTruthy();
    });
    await rt.fireEvent.press(rt.screen.getByText('Logout'));
    await rt.until(() => {
      expect(rt.screen.getByText('Sign In to Floatplane')).toBeTruthy();
    });

    await rt.until(() => {
      expect(rt.screen.getByText(/^FPQD-\d{4}$/)).toBeTruthy();
    });
    expect(rt.tcp.servers).toHaveLength(1);
    expect(rt.zeroconf.published).toHaveLength(1);
    const status = await phoneAsks(rt, { type: 'status' });
    const shownCode = userCodeOf(status);
    expect(shownCode).toMatch(/^FPQD-\d{4}$/);
    expect(rt.screen.getByText(shownCode)).toBeTruthy();
    expect(status).toEqual(signedOutStatus(shownCode, expiresIn(status)));
  });

  it('keeps its id, falls back to a free port and survives misbehaving phones', async () => {
    rt.secureStore.items.set('sinkplane.companion.id', 'kept-tv-id');
    rt.tcp.busyPorts.add(52817);
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await bootSignedOut(rt);

    expect(rt.zeroconf.published[0]).toMatchObject({
      port: 49152,
      txt: { v: '1', id: 'kept-tv-id' },
    });

    const idle = listeningServer(rt).connect();
    await rt.advanceTime(5000);
    expect(idle.destroyed).toBe(true);

    const reset = listeningServer(rt).connect();
    await rt.act(async () => {
      reset.fail(new Error('ECONNRESET'));
      await Promise.resolve();
    });
    expect(reset.destroyed).toBe(true);
    expect(consoleError).toHaveBeenCalledWith(
      '[Companion] Connection error:',
      new Error('ECONNRESET'),
    );

    const status = await phoneAsks(rt, { type: 'status' });
    expect(status).toEqual(signedOutStatus('FPQD-1001', expiresIn(status)));
    consoleError.mockRestore();
  });

  it('stops advertising in the background and comes back when active', async () => {
    const { AppState } = jest.requireActual<typeof ReactNative>('react-native');
    const addEventListener = jest.spyOn(AppState, 'addEventListener');
    await bootSignedOut(rt);
    const onChange = addEventListener.mock.calls.at(-1)?.[1];

    await rt.act(async () => {
      onChange?.('background');
      await Promise.resolve();
    });
    await rt.until(() => {
      expect(rt.zeroconf.published).toEqual([]);
    });
    expect(rt.tcp.servers.map((server) => server.listening)).toEqual([false]);

    await rt.act(async () => {
      onChange?.('active');
      await Promise.resolve();
    });
    await waitForCompanion(rt);
    expect(rt.tcp.servers.map((server) => server.listening)).toEqual([false, true]);
    const status = await phoneAsks(rt, { type: 'status' });
    expect(status).toEqual(signedOutStatus('FPQD-1001', expiresIn(status)));
    addEventListener.mockRestore();
  });
});
