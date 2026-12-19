import { act, renderHook } from '@testing-library/react-native';

import { makeVideo } from '@/__tests__/e2e/helpers/fixture-videos';
import { techCreator } from '@/__tests__/e2e/helpers/fixture-world';
import { QUEUE_PARAM } from '@/constants/play-queue';
import { addToPlayQueue, clearPlayQueue, usePlayQueue } from '@/hooks/play-queue';
import { useQueueAdvance } from '@/hooks/useQueueAdvance';

const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

const video = (id: string, index: number) =>
  makeVideo({ id, channelId: 'ch-tech-main', creator: techCreator, index });

describe('useQueueAdvance', () => {
  const first = video('v-1', 0);
  const second = video('v-2', 1);

  beforeEach(() => {
    clearPlayQueue();
    mockReplace.mockReset();
  });

  it('calls onFinished and leaves the queue untouched outside queue mode', async () => {
    const onFinished = jest.fn();
    addToPlayQueue(first);
    addToPlayQueue(second);

    const { result } = await renderHook(() => ({
      onEnd: useQueueAdvance(first.id, false, onFinished),
      queue: usePlayQueue(),
    }));

    await act(() => {
      result.current.onEnd();
    });

    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(result.current.queue).toEqual([first, second]);
  });

  it('removes the finished video and replaces with the next queued video', async () => {
    const onFinished = jest.fn();
    addToPlayQueue(first);
    addToPlayQueue(second);

    const { result } = await renderHook(() => ({
      onEnd: useQueueAdvance(first.id, true, onFinished),
      queue: usePlayQueue(),
    }));

    await act(() => {
      result.current.onEnd();
    });

    expect(onFinished).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/video/[id]',
      params: { id: second.id, queue: QUEUE_PARAM },
    });
    expect(result.current.queue).toEqual([second]);
  });

  it('removes the last queued video and calls onFinished when nothing follows', async () => {
    const onFinished = jest.fn();
    addToPlayQueue(first);

    const { result } = await renderHook(() => ({
      onEnd: useQueueAdvance(first.id, true, onFinished),
      queue: usePlayQueue(),
    }));

    await act(() => {
      result.current.onEnd();
    });

    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(result.current.queue).toEqual([]);
  });
});
