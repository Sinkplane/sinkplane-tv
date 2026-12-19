import { useRouter } from 'expo-router';

import { QUEUE_PARAM } from '@/constants/play-queue';
import { advancePlayQueue } from '@/hooks/play-queue';

export function useQueueAdvance(
  videoId: string,
  inQueue: boolean,
  onFinished: () => void,
): () => void {
  const router = useRouter();
  return () => {
    if (!inQueue) {
      onFinished();
      return;
    }
    const next = advancePlayQueue(videoId);
    if (next === undefined) {
      onFinished();
      return;
    }
    router.replace({
      pathname: '/video/[id]',
      params: { id: next.id, queue: QUEUE_PARAM },
    });
  };
}
