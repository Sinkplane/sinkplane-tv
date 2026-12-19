import type { Video } from '@sinkplane/shared';

export const QUEUE_PARAM = '1';

export function isQueueParam(value: string | readonly string[] | undefined): boolean {
  if (typeof value === 'string') {
    return value === QUEUE_PARAM;
  }
  return Array.isArray(value) && value.includes(QUEUE_PARAM);
}

export function findQueuePosition(queue: readonly Video[], videoId: string): number | undefined {
  const index = queue.findIndex((video) => video.id === videoId);
  return index === -1 ? undefined : index + 1;
}

export function enqueueVideo(queue: readonly Video[], video: Video): readonly Video[] {
  if (queue.some((item) => item.id === video.id)) {
    return queue;
  }
  return [...queue, video];
}

export function removeVideo(queue: readonly Video[], videoId: string): readonly Video[] {
  if (!queue.some((item) => item.id === videoId)) {
    return queue;
  }
  return queue.filter((item) => item.id !== videoId);
}
