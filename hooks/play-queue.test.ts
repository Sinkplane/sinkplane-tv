import { act, renderHook } from '@testing-library/react-native';

import { makeVideo } from '@/__tests__/e2e/helpers/fixture-videos';
import { techCreator } from '@/__tests__/e2e/helpers/fixture-world';
import {
  addToPlayQueue,
  advancePlayQueue,
  clearPlayQueue,
  removeFromPlayQueue,
  usePlayQueue,
  useQueuePosition,
} from '@/hooks/play-queue';

const video = (id: string, index: number) =>
  makeVideo({ id, channelId: 'ch-tech-main', creator: techCreator, index });

describe('play-queue store', () => {
  const first = video('v-1', 0);
  const second = video('v-2', 1);
  const third = video('v-3', 2);

  beforeEach(() => {
    clearPlayQueue();
  });

  it('tracks queued videos and positions across subscribers and ignores no-op updates', async () => {
    const queueRender = jest.fn();
    const { result: queueHook, unmount: unmountQueue } = await renderHook(() => {
      queueRender();
      return usePlayQueue();
    });
    const { result: firstPos } = await renderHook(() => useQueuePosition(first.id));
    const { result: secondPos, unmount: unmountSecond } = await renderHook(() =>
      useQueuePosition(second.id),
    );

    expect(queueHook.current).toEqual([]);
    expect(firstPos.current).toBeUndefined();
    expect(secondPos.current).toBeUndefined();
    const rendersAtEmpty = queueRender.mock.calls.length;

    await act(() => {
      clearPlayQueue();
      removeFromPlayQueue('missing');
    });
    expect(queueRender).toHaveBeenCalledTimes(rendersAtEmpty);

    await act(() => {
      addToPlayQueue(first);
      addToPlayQueue(second);
    });
    expect(queueHook.current).toEqual([first, second]);
    expect(firstPos.current).toBe(1);
    expect(secondPos.current).toBe(2);

    const rendersAfterAdds = queueRender.mock.calls.length;
    await act(() => {
      addToPlayQueue(first);
    });
    expect(queueRender).toHaveBeenCalledTimes(rendersAfterAdds);
    expect(queueHook.current).toEqual([first, second]);

    await act(() => {
      removeFromPlayQueue(first.id);
    });
    expect(queueHook.current).toEqual([second]);
    expect(firstPos.current).toBeUndefined();
    expect(secondPos.current).toBe(1);

    await unmountQueue();
    await unmountSecond();
    await act(() => {
      addToPlayQueue(third);
      clearPlayQueue();
    });
    expect(firstPos.current).toBeUndefined();
  });

  it('advances through queued items and returns undefined once the last video ends', async () => {
    const { result } = await renderHook(() => usePlayQueue());

    await act(() => {
      addToPlayQueue(first);
      addToPlayQueue(second);
    });

    let next: ReturnType<typeof advancePlayQueue>;
    await act(() => {
      next = advancePlayQueue(first.id);
    });
    expect(next).toEqual(second);
    expect(result.current).toEqual([second]);

    await act(() => {
      next = advancePlayQueue(second.id);
    });
    expect(next).toBeUndefined();
    expect(result.current).toEqual([]);
  });
});
