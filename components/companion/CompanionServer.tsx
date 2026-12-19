import type { ReactElement } from 'react';
import { View } from 'react-native';

import { companionStyles } from '@/components/companion/companion-styles';
import { reportCompanionSession, startCompanionServer } from '@/hooks/companion-server';
import { type MountCallback, useMountCallback } from '@/hooks/useMountCallback';

interface CompanionServerProps {
  readonly signedIn: boolean;
}

export function CompanionServer({ signedIn }: CompanionServerProps): ReactElement {
  const attachServer = useMountCallback(startCompanionServer);
  const attachSession: MountCallback = () => reportCompanionSession(signedIn);
  return (
    <View ref={attachServer} style={companionStyles.hidden} pointerEvents="none">
      <View ref={attachSession} />
    </View>
  );
}
