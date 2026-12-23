import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface NotificationToastPortalProps {
  visible: boolean;
  children: React.ReactNode;
}

/**
 * Hiển thị banner thông báo nổi ở cạnh trên (tôn trọng Safe Area / tai thỏ) trên iOS & Android.
 */
export const NotificationToastPortal: React.FC<NotificationToastPortalProps> = ({
  visible,
  children,
}) => {
  const insets = useSafeAreaInsets();
  if (!visible) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { top: Math.max(insets.top + 8, 16) }]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 9999,
    elevation: 24,
  },
});
