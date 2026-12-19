import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import type { TokenResponse } from '@sinkplane/shared';

import { makeVideo } from '@/__tests__/e2e/helpers/fixture-videos';
import { fixtureUser, techCreator } from '@/__tests__/e2e/helpers/fixture-world';
import { sessionDouble } from '@/__tests__/unit/doubles/sinkplane-shared';
import { addToPlayQueue, clearPlayQueue, usePlayQueue } from '@/hooks/play-queue';
import { useCompleteDeviceSignIn } from '@/hooks/useCompleteDeviceSignIn';

const mockFetchProfile = jest.fn();

jest.mock('@sinkplane/shared', () => {
  const shared = jest.requireActual<Record<string, unknown>>(
    '@/__tests__/unit/doubles/sinkplane-shared',
  );
  return {
    ...shared,
    fetchProfile: (...args: unknown[]): unknown => mockFetchProfile(...args),
  };
});

const TOKEN_RESPONSE: TokenResponse = {
  accessToken: 'access-123',
  refreshToken: 'refresh-456',
  expiresIn: 3600,
};

function wrapper({ children }: { readonly children: ReactNode }): ReactElement {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useCompleteDeviceSignIn', () => {
  beforeEach(() => {
    clearPlayQueue();
    sessionDouble.current = { signIn: jest.fn() };
    mockFetchProfile.mockReset();
  });

  it('clears any queued videos when device sign-in completes', async () => {
    const queued = makeVideo({
      id: 'stale-video',
      channelId: 'ch-tech-main',
      creator: techCreator,
      index: 0,
    });
    addToPlayQueue(queued);
    mockFetchProfile.mockResolvedValue({ selfUser: fixtureUser });

    const { result } = await renderHook(
      () => ({
        isError: useCompleteDeviceSignIn(TOKEN_RESPONSE),
        queue: usePlayQueue(),
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(sessionDouble.current.signIn).toHaveBeenCalledTimes(1);
    });
    expect(result.current.isError).toBe(false);
    expect(result.current.queue).toEqual([]);
  });
});
