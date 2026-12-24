import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { QueueBadge } from '@/components/videos/QueueBadge';
import { VideoActionMenu } from '@/components/videos/VideoActionMenu';
import { formatDuration, formatLikes } from '@/components/videos/video-format';
import { WatchProgressBar } from '@/components/videos/WatchProgressBar';
import { imagePath } from '@/constants/image-path';
import {
  BORDER_WIDTH,
  FONT_SIZE,
  ICON_SIZE,
  OVERLAY_PADDING,
  RADIUS,
  SPACE,
} from '@/constants/layout';
import { useScale } from '@/hooks/useScale';
import { type Video } from '@sinkplane/shared';

interface VideoCardProps {
  readonly video: Video;
  readonly progress?: number | undefined;
}

const CARD_WIDTH = '23.5%';
const THUMBNAIL_SIZE = { width: 16, height: 9 };
const SHADOW = { radius: 6, focusedRadius: 8 };

const staticStyles = StyleSheet.create({
  container: { width: CARD_WIDTH },
  shadow: { shadowColor: '#000', shadowOpacity: 0.3, elevation: 6, flex: 1 },
  shadowFocused: { shadowOpacity: 0.5, elevation: 10 },
  card: { overflow: 'hidden', borderColor: 'transparent', flex: 1 },
  cardFocused: { borderColor: '#007AFF' },
  thumbnailContainer: { position: 'relative', width: '100%' },
  thumbnail: { width: '100%', aspectRatio: THUMBNAIL_SIZE.width / THUMBNAIL_SIZE.height },
  thumbnailPlaceholder: { backgroundColor: '#1a1a1a' },
  overlayContainer: { position: 'absolute', flexDirection: 'column' },
  overlayItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
  },
  overlayText: { color: '#fff', fontWeight: '600' },
  content: { flex: 1 },
  channel: { opacity: 0.7 },
});

function useVideoCardStyles(): ReturnType<typeof createScaledStyles> {
  return createScaledStyles(useScale());
}

function createScaledStyles(scale: number) {
  return StyleSheet.create({
    shadow: {
      borderRadius: RADIUS.md * scale,
      shadowOffset: { width: 0, height: SPACE.xs * scale },
      shadowRadius: SHADOW.radius * scale,
    },
    shadowFocused: { shadowRadius: SHADOW.focusedRadius * scale },
    card: { borderRadius: RADIUS.md * scale, borderWidth: BORDER_WIDTH.thick * scale },
    overlayContainer: { bottom: SPACE.sm * scale, right: SPACE.sm * scale, gap: SPACE.xs * scale },
    overlayItem: {
      borderRadius: RADIUS.sm * scale,
      paddingHorizontal: OVERLAY_PADDING.horizontal * scale,
      paddingVertical: OVERLAY_PADDING.vertical * scale,
      gap: SPACE.xs * scale,
    },
    overlayText: { fontSize: FONT_SIZE.caption * scale },
    content: { padding: SPACE.md * scale },
    title: { marginBottom: SPACE.xs * scale },
    channel: { fontSize: FONT_SIZE.caption * scale },
  });
}

function CardOverlay({ video }: { readonly video: Video }): ReactElement {
  const scale = useScale();
  const styles = useVideoCardStyles();
  const itemStyle = [staticStyles.overlayItem, styles.overlayItem];
  const textStyle = [staticStyles.overlayText, styles.overlayText];
  return (
    <View style={[staticStyles.overlayContainer, styles.overlayContainer]}>
      <View style={itemStyle}>
        <Ionicons name="heart" size={ICON_SIZE.sm * scale} color="#fff" />
        <ThemedText style={textStyle}>{formatLikes(video.likes)}</ThemedText>
      </View>
      <View style={itemStyle}>
        <Ionicons name="time" size={ICON_SIZE.sm * scale} color="#fff" />
        <ThemedText style={textStyle}>{formatDuration(video.metadata.videoDuration)}</ThemedText>
      </View>
    </View>
  );
}

function CardThumbnail({ video, progress }: VideoCardProps): ReactElement {
  const thumbnailUri = imagePath(video.thumbnail);
  return (
    <View style={staticStyles.thumbnailContainer}>
      {thumbnailUri === undefined ? (
        <View style={[staticStyles.thumbnail, staticStyles.thumbnailPlaceholder]} />
      ) : (
        <Image source={{ uri: thumbnailUri }} style={staticStyles.thumbnail} resizeMode="cover" />
      )}
      <WatchProgressBar
        progress={progress}
        duration={video.metadata.videoDuration}
        testID={`video-progress-${video.id}`}
      />
      <QueueBadge videoId={video.id} />
      <CardOverlay video={video} />
    </View>
  );
}

function CardFrame({
  video,
  progress,
  isFocused,
}: VideoCardProps & { readonly isFocused: boolean }): ReactElement {
  const styles = useVideoCardStyles();
  return (
    <ThemedView
      style={[
        staticStyles.shadow,
        styles.shadow,
        isFocused && [staticStyles.shadowFocused, styles.shadowFocused],
      ]}
    >
      <ThemedView style={[staticStyles.card, styles.card, isFocused && staticStyles.cardFocused]}>
        <CardThumbnail video={video} progress={progress} />
        <ThemedView style={[staticStyles.content, styles.content]}>
          <ThemedText type="defaultSemiBold" numberOfLines={1} style={styles.title}>
            {video.title}
          </ThemedText>
          <ThemedText numberOfLines={1} style={[staticStyles.channel, styles.channel]}>
            {video.channel.title}
          </ThemedText>
        </ThemedView>
      </ThemedView>
    </ThemedView>
  );
}

export function VideoCard({ video, progress }: VideoCardProps): ReactElement {
  const [isFocused, setIsFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useRouter();

  return (
    <>
      <Pressable
        testID={`video-card-${video.id}`}
        onPress={() => {
          router.push(`/video/${video.id}`);
        }}
        onLongPress={() => {
          setMenuOpen(true);
        }}
        onFocus={() => {
          setIsFocused(true);
        }}
        onBlur={() => {
          setIsFocused(false);
        }}
        style={staticStyles.container}
      >
        <CardFrame video={video} progress={progress} isFocused={isFocused} />
      </Pressable>
      {menuOpen && (
        <VideoActionMenu
          video={video}
          visible
          onClose={() => {
            setMenuOpen(false);
          }}
        />
      )}
    </>
  );
}
