import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { createPortal } from 'react-dom';
import type { NotificationToastPortalProps } from './NotificationToastPortal';

/**
 * Trên Web, render banner thông báo nổi trực tiếp vào document.body bằng createPortal
 * với position: fixed & zIndex cao nhất để luôn nổi trên mọi Modal/ScrollView.
 */
export const NotificationToastPortal: React.FC<NotificationToastPortalProps> = ({
  visible,
  children,
}) => {
  const { width } = useWindowDimensions();
  if (!visible) return null;

  const isDesktop = width >= 640;
  const content = (
    <View
      pointerEvents="box-none"
      style={[
        styles.root,
        isDesktop ? styles.desktopPos : styles.mobilePos,
      ]}
    >
      <View pointerEvents="auto" style={styles.inner}>
        {children}
      </View>
    </View>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(content, document.body);
  }

  return content;
};

const styles = StyleSheet.create({
  root: {
    position: 'fixed' as any,
    zIndex: 2147483100,
    pointerEvents: 'none' as any,
  },
  desktopPos: {
    top: 16,
    right: 16,
    width: 396,
    maxWidth: 'calc(100vw - 32px)' as any,
  },
  mobilePos: {
    top: 12,
    left: 12,
    right: 12,
  },
  inner: {
    width: '100%',
  },
});
