import type { ReactElement } from 'react';
import { View } from 'react-native';

import { companionStyles } from '@/components/companion/companion-styles';
import { useCompanionPlay } from '@/hooks/useCompanionPlay';

export function CompanionPlayHandler(): ReactElement {
  const attachPlay = useCompanionPlay();
  return <View ref={attachPlay} style={companionStyles.hidden} pointerEvents="none" />;
}
