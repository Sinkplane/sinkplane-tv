import type { OnVideoErrorData } from 'react-native-video';

import { resetCompanionNetwork } from './mock-companion-network';

export {
  MockTcpServer,
  type MockTcpSocket,
  mockTcpState,
  mockZeroconfState,
} from './mock-companion-network';

export interface MockVideoProps {
  source?: {
    uri: string;
    headers?: Record<string, string>;
    metadata?: { title?: string; subtitle?: string; description?: string; imageUri?: string };
  };
  paused?: boolean;
  controls?: boolean;
  playbackSpeeds?: number[];
  captionTracks?: {
    id: string;
    uri: string;
    language?: string;
    subtitle?: string;
    headers?: Record<string, string>;
  }[];
  selectedCaptionTrackId?: string;
  onCaptionTrackChange?: (e: { trackId?: string }) => void;
  rate?: number;
  onPlaybackRateChange?: (e: { playbackRate: number; selectedPlaybackRate?: number }) => void;
  resizeMode?: string;
  poster?: unknown;
  playInBackground?: boolean;
  playWhenInactive?: boolean;
  ignoreSilentSwitch?: string;
  preventsDisplaySleepDuringVideoPlayback?: boolean;
  style?: unknown;
  onLoad?: (data: { duration: number; currentTime: number }) => void;
  onReadyForDisplay?: () => void;
  onBuffer?: (data: { isBuffering: boolean }) => void;
  onProgress?: (data: { currentTime: number; playableDuration?: number }) => void;
  onPlaybackStateChanged?: (data: { isPlaying: boolean; isSeeking: boolean }) => void;
  onError?: (e: OnVideoErrorData) => void;
  onEnd?: () => void;
}

export interface MockVideoState {
  props: MockVideoProps | null;
  seeks: number[];
  mountCount: number;
}

export const mockVideoState: MockVideoState = { props: null, seeks: [], mountCount: 0 };

export const mockSecureStore = {
  items: new Map<string, string>(),
  keyDelaysMs: new Map<string, number>(),
};

export const mockSplashState = { hideCount: 0 };

export const mockAsyncStorage = { items: new Map<string, string>() };

export const mockCookieState = {
  cookies: new Map<string, { url: string; name: string; value: string }>(),
};

export function resetNativeMockState(): void {
  mockSecureStore.items.clear();
  mockSecureStore.keyDelaysMs.clear();
  mockSplashState.hideCount = 0;
  mockAsyncStorage.items.clear();
  mockVideoState.props = null;
  mockVideoState.seeks = [];
  mockVideoState.mountCount = 0;
  mockCookieState.cookies.clear();
  resetCompanionNetwork();
}
