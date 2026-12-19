import { usePathname, useRouter } from 'expo-router';

import { isVideoPath } from '@/constants/companion';
import { onCompanionPlay } from '@/hooks/companion-server';
import type { MountCallback } from '@/hooks/useMountCallback';

type Router = ReturnType<typeof useRouter>;

function openVideo(router: Router, pathname: string, postId: string): void {
  const href = `/video/${postId}` as const;
  if (isVideoPath(pathname)) {
    router.replace(href);
  } else {
    router.push(href);
  }
}

export function useCompanionPlay(): MountCallback {
  const router = useRouter();
  const pathname = usePathname();
  return () =>
    onCompanionPlay((postId) => {
      openVideo(router, pathname, postId);
    });
}
