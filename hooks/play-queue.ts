import { useSyncExternalStore } from 'react';
import type { Video } from '@sinkplane/shared';

import { enqueueVideo, findQueuePosition, removeVideo } from '@/constants/play-queue';

const listeners = new Set<() => void>();
let queue: readonly Video[] = [];

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function updateQueue(next: readonly Video[]): void {
  queue = next;
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): readonly Video[] {
  return queue;
}

export function addToPlayQueue(video: Video): void {
  updateQueue(enqueueVideo(queue, video));
}

export function removeFromPlayQueue(videoId: string): void {
  updateQueue(removeVideo(queue, videoId));
}

export function clearPlayQueue(): void {
  if (queue.length === 0) {
    return;
  }
  updateQueue([]);
}

export function advancePlayQueue(finishedId: string): Video | undefined {
  removeFromPlayQueue(finishedId);
  return queue[0];
}

export function usePlayQueue(): readonly Video[] {
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function useQueuePosition(videoId: string): number | undefined {
  return useSyncExternalStore(subscribe, () => findQueuePosition(queue, videoId));
}
