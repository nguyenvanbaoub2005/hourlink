import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { createPortal } from 'react-dom';
import type { AppAlertPortalProps } from './AppAlertPortal';

/**
 * Trên Web, render hộp thoại trực tiếp vào document.body bằng createPortal với zIndex cao nhất
 * để luôn nổi trên mọi Modal khác đang mở (đổi lịch, hủy lịch, hoàn thành, chat sheet...).
 */
export const AppAlertPortal: React.FC<AppAlertPortalProps> = ({
  visible,
  onRequestClose,
  children,
}) => {
  useEffect(() => {
    if (!visible || typeof window === 'undefined') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onRequestClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, onRequestClose]);

  if (!visible) return null;

  const content = (
    <View style={styles.webOverlay} accessibilityViewIsModal>
      {children}
    </View>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(content, document.body);
  }

  return content;
};

const styles = StyleSheet.create({
  webOverlay: {
    position: 'fixed' as any,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2147483000,
  },
});
