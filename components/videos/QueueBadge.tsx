import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@sinkplane/shared';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { FONT_SIZE, ICON_SIZE, OVERLAY_PADDING, RADIUS, SPACE } from '@/constants/layout';
import { useQueuePosition } from '@/hooks/play-queue';
import { useIsDarkMode, usePalette } from '@/hooks/usePalette';
import { useScale } from '@/hooks/useScale';

interface QueueBadgeProps {
  readonly videoId: string;
}

const LIGHT_FOREGROUND = '#FFFFFF';

const staticStyles = StyleSheet.create({
  badge: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
  },
  text: {
    fontWeight: '600',
  },
});

function useQueueBadgeStyles(backgroundColor: string) {
  const scale = useScale();
  return StyleSheet.create({
    badge: {
      top: SPACE.sm * scale,
      left: SPACE.sm * scale,
      borderRadius: RADIUS.sm * scale,
      paddingHorizontal: OVERLAY_PADDING.horizontal * scale,
      paddingVertical: OVERLAY_PADDING.vertical * scale,
      gap: SPACE.xs * scale,
      backgroundColor,
    },
    text: {
      fontSize: FONT_SIZE.caption * scale,
    },
  });
}

export function QueueBadge({ videoId }: QueueBadgeProps): ReactElement | null {
  const position = useQueuePosition(videoId);
  const scale = useScale();
  const isDarkMode = useIsDarkMode();
  const palette = usePalette();
  const styles = useQueueBadgeStyles(palette.tint);

  if (position === undefined) {
    return null;
  }

  const foregroundColor = isDarkMode ? Colors.dark.background : LIGHT_FOREGROUND;

  return (
    <View testID={`video-queue-badge-${videoId}`} style={[staticStyles.badge, styles.badge]}>
      <Ionicons name="list" size={ICON_SIZE.sm * scale} color={foregroundColor} />
      <ThemedText
        lightColor={foregroundColor}
        darkColor={foregroundColor}
        style={[staticStyles.text, styles.text]}
      >
        #{position}
      </ThemedText>
    </View>
  );
}
