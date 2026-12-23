import React from 'react';
import { Modal } from 'react-native';

export interface AppAlertPortalProps {
  visible: boolean;
  onRequestClose: () => void;
  children: React.ReactNode;
}

export const AppAlertPortal: React.FC<AppAlertPortalProps> = ({
  visible,
  onRequestClose,
  children,
}) => {
  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      statusBarTranslucent
      onRequestClose={onRequestClose}
    >
      {children}
    </Modal>
  );
};
