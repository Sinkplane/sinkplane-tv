import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
let showingAllSubscriptions = true;

function setShowingAllSubscriptions(next: boolean): void {
  if (showingAllSubscriptions === next) {
    return;
  }
  showingAllSubscriptions = next;
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return showingAllSubscriptions;
}

export function showAllSubscriptions(): void {
  setShowingAllSubscriptions(true);
}

export function showActiveCreator(): void {
  setShowingAllSubscriptions(false);
}

export function useShowsAllSubscriptions(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot);
}
