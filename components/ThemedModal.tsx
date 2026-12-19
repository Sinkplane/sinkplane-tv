import type { ReactElement } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Colors } from '@sinkplane/shared';

import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { FONT_SIZE, RADIUS, SPACE } from '@/constants/layout';
import { useIsDarkMode, usePalette } from '@/hooks/usePalette';
import { useScale } from '@/hooks/useScale';

const MODAL_MAX_WIDTH = 600;
const LIST_MAX_HEIGHT = 400;
const HEADER_TITLE_LINES = 2;
const DIVIDER_ALPHA = '40';
const FOCUSED_LIGHT_TEXT = '#FFFFFF';

interface ThemedModalProps<T> {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly data: readonly T[];
  readonly renderItem: (item: T) => ReactElement | null;
  readonly keyExtractor: (item: T) => string;
}

const staticStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  headerTitle: {
    flex: 1,
  },
  closeButtonText: {
    fontWeight: 'bold',
  },
});

function useThemedModalStyles() {
  const scale = useScale();
  const palette = usePalette();
  return StyleSheet.create({
    modalContainer: { width: '80%', maxWidth: MODAL_MAX_WIDTH * scale, maxHeight: '80%' },
    modalContent: { borderRadius: RADIUS.lg * scale, padding: SPACE.xxl * scale },
    header: {
      marginBottom: SPACE.xl * scale,
      borderBottomColor: `${palette.tint}${DIVIDER_ALPHA}`,
      paddingBottom: SPACE.md * scale,
    },
    closeButton: {
      padding: SPACE.sm * scale,
      marginLeft: SPACE.lg * scale,
      borderRadius: RADIUS.sm * scale,
    },
    closeButtonText: { fontSize: FONT_SIZE.heading * scale },
    listView: { maxHeight: LIST_MAX_HEIGHT * scale },
  });
}

function ModalCloseButton({ onClose }: { readonly onClose: () => void }): ReactElement {
  const isDarkMode = useIsDarkMode();
  const palette = usePalette();
  const styles = useThemedModalStyles();
  const focusedText = isDarkMode ? Colors.dark.background : FOCUSED_LIGHT_TEXT;

  return (
    <Pressable
      onPress={onClose}
      testID="modal-close-button"
      style={({ focused }) => [styles.closeButton, focused && { backgroundColor: palette.tint }]}
    >
      {({ focused }) => {
        const color = focused ? focusedText : palette.text;
        return (
          <ThemedText
            lightColor={color}
            darkColor={color}
            style={[staticStyles.closeButtonText, styles.closeButtonText]}
          >
            ✕
          </ThemedText>
        );
      }}
    </Pressable>
  );
}

export function ThemedModal<T>({
  visible,
  onClose,
  title,
  data,
  renderItem,
  keyExtractor,
}: ThemedModalProps<T>): ReactElement {
  const styles = useThemedModalStyles();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={staticStyles.overlay}>
        <View style={styles.modalContainer}>
          <ThemedView style={[staticStyles.modalContent, styles.modalContent]}>
            <ThemedView style={[staticStyles.header, styles.header]}>
              <ThemedText
                type="title"
                numberOfLines={HEADER_TITLE_LINES}
                style={staticStyles.headerTitle}
              >
                {title}
              </ThemedText>
              <ModalCloseButton onClose={onClose} />
            </ThemedView>
            <ScrollView style={styles.listView}>
              {data.map((item) => (
                <View key={keyExtractor(item)}>{renderItem(item)}</View>
              ))}
            </ScrollView>
          </ThemedView>
        </View>
      </View>
    </Modal>
  );
}
