import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import type { Video } from '@sinkplane/shared';

import { ThemedButton } from '@/components/ThemedButton';
import { ThemedModal } from '@/components/ThemedModal';
import { SPACE } from '@/constants/layout';
import { addToPlayQueue, removeFromPlayQueue, useQueuePosition } from '@/hooks/play-queue';
import { useScale } from '@/hooks/useScale';

interface VideoActionMenuProps {
  readonly video: Video;
  readonly visible: boolean;
  readonly onClose: () => void;
}

interface MenuAction {
  readonly id: string;
  readonly title: string;
  readonly preferredFocus: boolean;
  readonly onPress: () => void;
}

function useActionMenuStyles() {
  const scale = useScale();
  return StyleSheet.create({
    actionButton: {
      marginBottom: SPACE.md * scale,
      width: '100%',
    },
  });
}

function queueAction(video: Video, position: number | undefined, onClose: () => void): MenuAction {
  if (position === undefined) {
    return {
      id: 'add-to-queue',
      title: 'Add to Queue',
      preferredFocus: true,
      onPress: () => {
        addToPlayQueue(video);
        onClose();
      },
    };
  }
  return {
    id: 'remove-from-queue',
    title: `Remove from Queue (#${String(position)})`,
    preferredFocus: true,
    onPress: () => {
      removeFromPlayQueue(video.id);
      onClose();
    },
  };
}

export function VideoActionMenu({ video, visible, onClose }: VideoActionMenuProps): ReactElement {
  const position = useQueuePosition(video.id);
  const router = useRouter();
  const styles = useActionMenuStyles();
  const actions: readonly MenuAction[] = [
    queueAction(video, position, onClose),
    {
      id: 'play-now',
      title: 'Play Now',
      preferredFocus: false,
      onPress: () => {
        onClose();
        router.push(`/video/${video.id}`);
      },
    },
  ];

  return (
    <ThemedModal
      visible={visible}
      onClose={onClose}
      title={video.title}
      data={actions}
      keyExtractor={(action) => action.id}
      renderItem={(action) => (
        <ThemedButton
          title={action.title}
          onPress={action.onPress}
          hasTVPreferredFocus={action.preferredFocus}
          style={styles.actionButton}
        />
      )}
    />
  );
}
