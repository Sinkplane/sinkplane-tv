import type { ReactElement } from 'react';
import { View } from 'react-native';
import { useSession } from '@sinkplane/shared';

import { companionStyles } from '@/components/companion/companion-styles';
import { reportQueueSession, takePhoneQueueRequests } from '@/hooks/companion-queue';
import { type MountCallback, useMountCallback } from '@/hooks/useMountCallback';

export function CompanionQueueHandler(): ReactElement {
  const { token } = useSession();
  const attachQueue = useMountCallback(takePhoneQueueRequests);
  const attachSession: MountCallback = () => reportQueueSession(token ?? null);
  return (
    <View ref={attachQueue} style={companionStyles.hidden} pointerEvents="none">
      <View ref={attachSession} />
    </View>
  );
}
