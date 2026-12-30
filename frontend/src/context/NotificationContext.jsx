import React, { createContext, useState, useEffect, useCallback } from 'react';
import NotificationModal from '../components/UI/NotificationModal';

export const NotificationContext = createContext({
  showNotification: () => {},
  showConfirm: () => {}
});

export const NotificationProvider = ({ children }) => {
  const [modalState, setModalState] = useState({
    isOpen: false,
    title: '',
    message: '',
    type: 'info',
    confirmText: 'OK',
    cancelText: 'Cancel',
    isConfirm: false,
    isDanger: false,
    onConfirm: null
  });

  const closeModal = useCallback(() => {
    setModalState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const showNotification = useCallback(({
    title = 'Notification',
    message = '',
    type = 'info', // 'success' | 'error' | 'info' | 'warning'
    confirmText = 'OK'
  }) => {
    setModalState({
      isOpen: true,
      title,
      message,
      type,
      confirmText,
      cancelText: 'Cancel',
      isConfirm: false,
      isDanger: type === 'error' || type === 'danger',
      onConfirm: null
    });
  }, []);

  const showConfirm = useCallback(({
    title = 'Confirm Action',
    message = '',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    isDanger = false,
    onConfirm
  }) => {
    setModalState({
      isOpen: true,
      title,
      message,
      type: isDanger ? 'danger' : 'warning',
      confirmText,
      cancelText,
      isConfirm: true,
      isDanger,
      onConfirm
    });
  }, []);

  // Override native window.alert so any legacy/native alerts trigger our centered modal UI
  useEffect(() => {
    const originalAlert = window.alert;
    window.alert = (msg) => {
      showNotification({
        title: 'Notification',
        message: typeof msg === 'object' ? JSON.stringify(msg) : String(msg || ''),
        type: 'info',
        confirmText: 'OK'
      });
    };

    return () => {
      window.alert = originalAlert;
    };
  }, [showNotification]);

  return (
    <NotificationContext.Provider value={{ showNotification, showConfirm }}>
      {children}
      <NotificationModal
        isOpen={modalState.isOpen}
        onClose={closeModal}
        onConfirm={modalState.onConfirm}
        title={modalState.title}
        message={modalState.message}
        type={modalState.type}
        confirmText={modalState.confirmText}
        cancelText={modalState.cancelText}
        isConfirm={modalState.isConfirm}
        isDanger={modalState.isDanger}
      />
    </NotificationContext.Provider>
  );
};
