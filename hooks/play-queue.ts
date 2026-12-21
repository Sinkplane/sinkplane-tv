import { useSyncExternalStore } from 'react';

import {
  enqueueVideo,
  findQueuePosition,
  removeVideo,
  type QueuedVideo,
} from '@/constants/play-queue';

const listeners = new Set<() => void>();
let queue: readonly QueuedVideo[] = [];

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function updateQueue(next: readonly QueuedVideo[]): void {
  queue = next;
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): readonly QueuedVideo[] {
  return queue;
}

export function addToPlayQueue(video: QueuedVideo): void {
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

export function advancePlayQueue(finishedId: string): QueuedVideo | undefined {
  removeFromPlayQueue(finishedId);
  return queue[0];
}

export function usePlayQueue(): readonly QueuedVideo[] {
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function useQueuePosition(videoId: string): number | undefined {
  return useSyncExternalStore(subscribe, () => findQueuePosition(queue, videoId));
}
