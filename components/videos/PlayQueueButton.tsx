import { useRouter } from 'expo-router';
import { useState, type ReactElement } from 'react';

import { ThemedButton } from '@/components/ThemedButton';
import { QueueManagerModal } from '@/components/videos/QueueManagerModal';
import { QUEUE_PARAM, type QueuedVideo } from '@/constants/play-queue';
import { usePlayQueue } from '@/hooks/play-queue';

interface ActivePlayQueueButtonProps {
  readonly queue: readonly QueuedVideo[];
  readonly first: QueuedVideo;
}

function ActivePlayQueueButton({ queue, first }: ActivePlayQueueButtonProps): ReactElement {
  const router = useRouter();
  const [managerOpen, setManagerOpen] = useState(false);

  const startQueue = (): void => {
    router.push({ pathname: '/video/[id]', params: { id: first.id, queue: QUEUE_PARAM } });
  };

  return (
    <>
      <ThemedButton
        testID="play-queue-button"
        title={`▶ Play Queue (${String(queue.length)})`}
        onPress={startQueue}
        onLongPress={() => {
          setManagerOpen(true);
        }}
      />
      {managerOpen && (
        <QueueManagerModal
          queue={queue}
          visible
          onStartQueue={startQueue}
          onClose={() => {
            setManagerOpen(false);
          }}
        />
      )}
    </>
  );
}

export function PlayQueueButton(): ReactElement | null {
  const queue = usePlayQueue();
  const [first] = queue;
  if (first === undefined) {
    return null;
  }
  return <ActivePlayQueueButton queue={queue} first={first} />;
}
