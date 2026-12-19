import { type ReactElement, type RefObject, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useSession } from '@sinkplane/shared';

import { alertLaunchError } from '@/components/videos/launch-error';
import { PlaybackErrorAlert } from '@/components/videos/PlaybackErrorAlert';
import { RelatedVideosGrid } from '@/components/videos/RelatedVideosGrid';
import { VideoPlayer, type VideoPlayerController } from '@/components/videos/VideoPlayer';
import { isQueueParam } from '@/constants/play-queue';
import { useQueueAdvance } from '@/hooks/useQueueAdvance';
import {
  type PlaybackSession,
  type ReadyPlayback,
  type VideoPlayback,
  useVideoPlayback,
} from '@/hooks/useVideoPlayback';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loader: {
    position: 'absolute',
    zIndex: 1,
  },
});

const useScreenPlayback = (
  id: string,
): {
  session: PlaybackSession;
  playback: VideoPlayback;
} => {
  const { token, tokenExpiration } = useSession();
  const session = { token: token ?? undefined, tokenExpiration: tokenExpiration ?? undefined };
  return { session, playback: useVideoPlayback(id, session) };
};

interface PlayerStageProps {
  readonly id: string;
  readonly session: PlaybackSession;
  readonly playback: ReadyPlayback;
  readonly controllerRef: RefObject<VideoPlayerController | null>;
  readonly onLoadingChange: (loading: boolean) => void;
  readonly onEnd: () => void;
}

const PlayerStage = ({
  id,
  session,
  playback,
  controllerRef,
  onLoadingChange,
  onEnd,
}: PlayerStageProps): ReactElement => (
  <VideoPlayer
    id={id}
    token={session.token}
    source={playback.source}
    controllerRef={controllerRef}
    handleLoad={() => {
      onLoadingChange(false);
    }}
    handleBuffer={({ isBuffering }) => {
      onLoadingChange(isBuffering);
    }}
    handleError={alertLaunchError}
    handleEnd={onEnd}
    initialSeek={playback.initialSeek}
    captionTracks={playback.captionTracks}
    {...playback.preferences}
  />
);

interface VideoDetailContentProps {
  readonly id: string;
  readonly inQueue: boolean;
}

function useVideoDetailState(id: string, inQueue: boolean) {
  const controllerRef = useRef<VideoPlayerController>(null);
  const [videoLoading, setVideoLoading] = useState(true);
  const [hasEnded, setHasEnded] = useState(false);
  const [queueActive, setQueueActive] = useState(inQueue);
  const handleEnd = useQueueAdvance(id, queueActive, () => {
    setQueueActive(false);
    setHasEnded(true);
  });
  const handleReplay = (): void => {
    setHasEnded(false);
    setVideoLoading(false);
    controllerRef.current?.replay();
  };
  return { controllerRef, videoLoading, setVideoLoading, hasEnded, handleEnd, handleReplay };
}

function VideoDetailContent({ id, inQueue }: VideoDetailContentProps): ReactElement {
  const { session, playback } = useScreenPlayback(id);
  const state = useVideoDetailState(id, inQueue);

  return (
    <View style={styles.container}>
      {(playback.status !== 'ready' || state.videoLoading) && (
        <ActivityIndicator testID="video-loading" style={styles.loader} size="large" />
      )}
      {playback.status === 'ready' && (
        <PlayerStage
          id={id}
          session={session}
          playback={playback}
          controllerRef={state.controllerRef}
          onLoadingChange={state.setVideoLoading}
          onEnd={state.handleEnd}
        />
      )}
      {state.hasEnded && (
        <RelatedVideosGrid
          videoId={id}
          token={session.token}
          tokenExpiration={session.tokenExpiration}
          onReplay={state.handleReplay}
        />
      )}
      {playback.status === 'failed' && <PlaybackErrorAlert />}
    </View>
  );
}

export default function VideoDetailScreen(): ReactElement {
  const { id, queue } = useLocalSearchParams<{ id: string; queue?: string }>();
  const inQueue = isQueueParam(queue);
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <VideoDetailContent key={`${id}:${String(inQueue)}`} id={id} inQueue={inQueue} />
    </>
  );
}
