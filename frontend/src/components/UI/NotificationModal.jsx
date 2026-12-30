import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Trash2, CheckCircle, Bell, Info, X, AlertCircle } from 'lucide-react';
import styles from './NotificationModal.module.css';

const NotificationModal = ({
  isOpen,
  onClose,
  onConfirm,
  title = "Notification",
  message = "",
  type = "info", // 'success' | 'error' | 'info' | 'warning' | 'danger'
  confirmText = "OK",
  cancelText = "Cancel",
  isConfirm = false,
  isDanger = false
}) => {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Determine effective type & styling
  const effectiveType = isDanger ? 'danger' : type;

  const getIcon = () => {
    switch (effectiveType) {
      case 'danger':
      case 'error':
        return isDanger ? <Trash2 size={28} /> : <AlertCircle size={28} />;
      case 'warning':
        return <AlertTriangle size={28} />;
      case 'success':
        return <CheckCircle size={28} />;
      case 'info':
      default:
        return <Bell size={28} />;
    }
  };

  const getIconContainerClass = () => {
    switch (effectiveType) {
      case 'danger':
      case 'error':
        return styles.iconContainerDanger;
      case 'warning':
        return styles.iconContainerWarning;
      case 'success':
        return styles.iconContainerSuccess;
      case 'info':
      default:
        return styles.iconContainerInfo;
    }
  };

  const getConfirmButtonClass = () => {
    switch (effectiveType) {
      case 'danger':
      case 'error':
        return styles.confirmButtonDanger;
      case 'warning':
        return styles.confirmButtonWarning;
      case 'success':
        return styles.confirmButtonSuccess;
      case 'info':
      default:
        return styles.confirmButtonInfo;
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className={styles.backdrop}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
        >
          <motion.div
            className={styles.modalCard}
            initial={{ opacity: 0, scale: 0.85, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button className={styles.closeButton} onClick={onClose} aria-label="Close modal">
              <X size={18} />
            </button>

            <div className={getIconContainerClass()}>
              {getIcon()}
            </div>

            <h3 className={styles.title}>{title}</h3>
            {message && <p className={styles.message}>{message}</p>}

            <div className={styles.actions}>
              {(isConfirm || onConfirm) && (
                <button
                  type="button"
                  className={styles.cancelButton}
                  onClick={onClose}
                >
                  {cancelText}
                </button>
              )}
              <button
                type="button"
                className={getConfirmButtonClass()}
                onClick={() => {
                  if (onConfirm) onConfirm();
                  onClose();
                }}
              >
                {effectiveType === 'danger' && isConfirm && <Trash2 size={16} />}
                <span>{confirmText}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default NotificationModal;
