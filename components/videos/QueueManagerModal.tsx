import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';

import { ThemedButton } from '@/components/ThemedButton';
import { ThemedModal } from '@/components/ThemedModal';
import { SPACE } from '@/constants/layout';
import type { QueuedVideo } from '@/constants/play-queue';
import { clearPlayQueue, removeFromPlayQueue } from '@/hooks/play-queue';
import { useScale } from '@/hooks/useScale';

interface QueueManagerModalProps {
  readonly queue: readonly QueuedVideo[];
  readonly visible: boolean;
  readonly onStartQueue: () => void;
  readonly onClose: () => void;
}

interface ManagerAction {
  readonly id: string;
  readonly title: string;
  readonly preferredFocus: boolean;
  readonly onPress: () => void;
}

function useQueueManagerStyles() {
  const scale = useScale();
  return StyleSheet.create({
    actionButton: {
      marginBottom: SPACE.md * scale,
      width: '100%',
    },
  });
}

function buildManagerActions(
  queue: readonly QueuedVideo[],
  onStartQueue: () => void,
  onClose: () => void,
): readonly ManagerAction[] {
  const removeActions: readonly ManagerAction[] = queue.map((video, index) => ({
    id: `remove-${video.id}`,
    title: `Remove #${String(index + 1)} · ${video.title}`,
    preferredFocus: false,
    onPress: () => {
      removeFromPlayQueue(video.id);
    },
  }));
  return [
    {
      id: 'play-queue',
      title: 'Play Queue',
      preferredFocus: true,
      onPress: () => {
        onClose();
        onStartQueue();
      },
    },
    ...removeActions,
    {
      id: 'clear-queue',
      title: 'Clear Queue',
      preferredFocus: false,
      onPress: () => {
        clearPlayQueue();
      },
    },
  ];
}

export function QueueManagerModal({
  queue,
  visible,
  onStartQueue,
  onClose,
}: QueueManagerModalProps): ReactElement {
  const styles = useQueueManagerStyles();
  const actions = buildManagerActions(queue, onStartQueue, onClose);

  return (
    <ThemedModal
      visible={visible}
      onClose={onClose}
      title="Play Queue"
      data={actions}
      keyExtractor={(action) => action.id}
      renderItem={(action) => (
        <ThemedButton
          testID={`queue-action-${action.id}`}
          title={action.title}
          onPress={action.onPress}
          hasTVPreferredFocus={action.preferredFocus}
          numberOfLines={1}
          style={styles.actionButton}
        />
      )}
    />
  );
}
