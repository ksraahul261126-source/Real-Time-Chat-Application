import React from 'react';
import NotificationModal from './NotificationModal';

const ConfirmModal = ({ 
  isOpen, 
  onClose, 
  onConfirm, 
  title = "Delete Message?", 
  message = "Are you sure you want to delete this message? This action cannot be undone.", 
  confirmText = "Delete", 
  cancelText = "Cancel",
  isDanger = true 
}) => {
  return (
    <NotificationModal
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      title={title}
      message={message}
      confirmText={confirmText}
      cancelText={cancelText}
      isDanger={isDanger}
      isConfirm={true}
      type={isDanger ? 'danger' : 'warning'}
    />
  );
};

export default ConfirmModal;
