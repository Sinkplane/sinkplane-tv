import type { ReactElement } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useThemeColor } from '@sinkplane/shared';

import { MenuItem } from '@/components/profile-menu/MenuItem';
import {
  type ProfileMenuStyles,
  staticMenuStyles,
} from '@/components/profile-menu/profile-menu-styles';
import { ICON_SIZE } from '@/constants/layout';
import { useScale } from '@/hooks/useScale';

interface AllSubscriptionsMenuItemProps {
  readonly isActive: boolean;
  readonly styles: ProfileMenuStyles;
  readonly onSelect: () => void;
}

export function AllSubscriptionsMenuItem({
  isActive,
  styles,
  onSelect,
}: AllSubscriptionsMenuItemProps): ReactElement {
  const backgroundColor = useThemeColor({}, 'background');
  const tintColor = useThemeColor({}, 'tint');
  const scale = useScale();

  return (
    <MenuItem
      hasTVPreferredFocus
      onPress={onSelect}
      style={[styles.menuItem, isActive && styles.activeMenuItem]}
    >
      {(focused) => (
        <View style={[staticMenuStyles.creatorItem, styles.creatorItem]}>
          <Ionicons
            size={ICON_SIZE.xl * scale}
            name="albums"
            color={focused ? backgroundColor : tintColor}
          />
          <Text
            style={[
              staticMenuStyles.menuItemTextNormal,
              styles.menuItemText,
              focused && { color: backgroundColor },
              isActive && staticMenuStyles.activeMenuItemText,
            ]}
          >
            All Subscriptions
          </Text>
        </View>
      )}
    </MenuItem>
  );
}
