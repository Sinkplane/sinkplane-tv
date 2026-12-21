import type { ReactElement } from 'react';

import { CompanionPlayHandler } from '@/components/companion/CompanionPlayHandler';
import { CompanionQueueHandler } from '@/components/companion/CompanionQueueHandler';
import { TabLayout as PlatformTabLayout } from '@/layouts/TabLayout';

export default function TabLayout(): ReactElement {
  return (
    <>
      <PlatformTabLayout />
      <CompanionPlayHandler />
      <CompanionQueueHandler />
    </>
  );
}
