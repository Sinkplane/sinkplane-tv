import type { ReactElement } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useSession, useTheme, useThemeColor } from '@sinkplane/shared';
import type { Creator } from '@sinkplane/shared/types/creator-list.interface';

import { AllSubscriptionsMenuItem } from '@/components/profile-menu/AllSubscriptionsMenuItem';
import { CreatorMenuItem } from '@/components/profile-menu/CreatorMenuItem';
import { MenuItem } from '@/components/profile-menu/MenuItem';
import {
  type ProfileMenuStyles,
  staticMenuStyles,
  useProfileMenuStyles,
} from '@/components/profile-menu/profile-menu-styles';
import { ICON_SIZE } from '@/constants/layout';
import {
  showActiveCreator,
  showAllSubscriptions,
  useShowsAllSubscriptions,
} from '@/hooks/feed-scope';
import { clearPlayQueue } from '@/hooks/play-queue';
import { useIsDarkMode } from '@/hooks/usePalette';
import { useScale } from '@/hooks/useScale';

interface ProfileMenuProps {
  readonly onClose: () => void;
}

interface MenuSectionProps extends ProfileMenuProps {
  readonly styles: ProfileMenuStyles;
}

function useSwitchCreator(onClose: () => void): (creator: Creator) => void {
  const { subscriptions, setCreator, setSubscription } = useSession();
  return (creator) => {
    const subscription = (subscriptions ?? []).find((sub) => sub.creator === creator.id);
    if (subscription !== undefined) {
      setSubscription(subscription);
      setCreator(creator);
      showActiveCreator();
    }
    onClose();
  };
}

function CreatorList({ onClose, styles }: MenuSectionProps): ReactElement | null {
  const { creators = [], creator: currentCreator } = useSession();
  const showsAll = useShowsAllSubscriptions();
  const switchCreator = useSwitchCreator(onClose);

  if (creators.length === 0) {
    return null;
  }
  return (
    <>
      <AllSubscriptionsMenuItem
        isActive={showsAll}
        styles={styles}
        onSelect={() => {
          showAllSubscriptions();
          onClose();
        }}
      />
      {creators.map((creator) => (
        <CreatorMenuItem
          key={creator.id}
          creator={creator}
          isActive={!showsAll && currentCreator?.id === creator.id}
          styles={styles}
          onSelect={switchCreator}
        />
      ))}
    </>
  );
}

function ThemeToggle({ onClose, styles }: MenuSectionProps): ReactElement {
  const { toggleColorScheme } = useTheme();
  const isDarkMode = useIsDarkMode();
  const tintColor = useThemeColor({}, 'tint');
  const backgroundColor = useThemeColor({}, 'background');
  const scale = useScale();

  return (
    <MenuItem
      onPress={() => {
        toggleColorScheme();
        onClose();
      }}
      style={styles.menuItem}
    >
      {(focused) => (
        <View style={[staticMenuStyles.creatorItem, styles.creatorItem]}>
          <Ionicons
            size={ICON_SIZE.lg * scale}
            name={isDarkMode ? 'sunny' : 'moon'}
            color={focused ? backgroundColor : tintColor}
          />
          <Text
            style={[
              staticMenuStyles.menuItemTextNormal,
              styles.menuItemText,
              focused && { color: backgroundColor },
            ]}
          >
            {isDarkMode ? 'Light Mode' : 'Dark Mode'}
          </Text>
        </View>
      )}
    </MenuItem>
  );
}

function LogoutItem({ onClose, styles }: MenuSectionProps): ReactElement {
  const { signOut } = useSession();
  const router = useRouter();
  const backgroundColor = useThemeColor({}, 'background');

  return (
    <MenuItem
      onPress={() => {
        onClose();
        clearPlayQueue();
        showAllSubscriptions();
        signOut();
        router.replace('/sign-in');
      }}
      style={styles.menuItem}
    >
      {(focused) => (
        <Text
          style={[
            styles.menuItemText,
            staticMenuStyles.menuItemLogoutText,
            focused && { color: backgroundColor },
          ]}
        >
          Logout
        </Text>
      )}
    </MenuItem>
  );
}

export function ProfileMenu({ onClose }: ProfileMenuProps): ReactElement {
  const styles = useProfileMenuStyles();

  return (
    <View style={[staticMenuStyles.menu, styles.menu]}>
      <Text style={[staticMenuStyles.menuTitle, styles.menuTitle]}>Switch Subscription</Text>
      <CreatorList onClose={onClose} styles={styles} />
      <View style={styles.divider} />
      <ThemeToggle onClose={onClose} styles={styles} />
      <View style={styles.divider} />
      <LogoutItem onClose={onClose} styles={styles} />
    </View>
  );
}
