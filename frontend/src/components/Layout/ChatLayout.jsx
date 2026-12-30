import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { io } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';
import ChatHeader from '../Header/ChatHeader';
import MessageList from '../Chat/MessageList';
import ChatInput from '../Input/ChatInput';
import ContactList from '../Sidebar/ContactList';
import SettingsView from '../Settings/SettingsView';
import ConfirmModal from '../UI/ConfirmModal';
import GroupMembersDrawer from '../Header/GroupMembersDrawer';
import { AuthContext } from '../../context/AuthContext';
import { NotificationContext } from '../../context/NotificationContext';
import styles from './ChatLayout.module.css';

const ChatLayout = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [editingMessage, setEditingMessage] = useState(null);
  const [typingUsers, setTypingUsers] = useState(new Set());
  const [showDeleteChatConfirm, setShowDeleteChatConfirm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [showGroupMembers, setShowGroupMembers] = useState(false);
  const [optimisticMessage, setOptimisticMessage] = useState(null);

  const { currentUser } = useContext(AuthContext);
  const { showNotification } = useContext(NotificationContext);

  useEffect(() => {
    const newSocket = io('http://localhost:3000');
    setSocket(newSocket);

    if (newSocket.connected && currentUser) {
      newSocket.emit('register_user', currentUser.id);
    }

    newSocket.on('connect', () => {
      if (currentUser) {
        newSocket.emit('register_user', currentUser.id);
      }
    });

    newSocket.on('online_users_list', (users) => setOnlineUsers(users));

    newSocket.on('user_online', (userId) => {
      setOnlineUsers(prev => [...new Set([...prev, userId.toString()])]);
    });
    newSocket.on('user_offline', (userId) => {
      setOnlineUsers(prev => prev.filter(id => id !== userId.toString()));
    });

    newSocket.on('typing_start', ({ senderId }) => {
      if (senderId !== undefined && senderId !== null) {
        setTypingUsers(prev => new Set([...prev, senderId.toString()]));
      }
    });

    newSocket.on('typing_stop', ({ senderId }) => {
      if (senderId !== undefined && senderId !== null) {
        setTypingUsers(prev => {
          const next = new Set(prev);
          next.delete(senderId.toString());
          return next;
        });
      }
    });

    return () => newSocket.close();
  }, []);

  useEffect(() => {
    if (socket && currentUser) {
      if (socket.connected) {
        socket.emit('register_user', currentUser.id);
      }
      const onConnect = () => {
        socket.emit('register_user', currentUser.id);
      };
      const onGroupUpdated = (updatedGroup) => {
        setSelectedUser((prev) => (prev && prev.id === updatedGroup.id ? { ...prev, ...updatedGroup } : prev));
      };
      socket.on('connect', onConnect);
      socket.on('group_updated', onGroupUpdated);
      return () => {
        socket.off('connect', onConnect);
        socket.off('group_updated', onGroupUpdated);
      };
    }
  }, [socket, currentUser]);


  const handleSelectUser = (user) => {
    setSelectedUser(user);
    setShowSettings(false);
    setSearchQuery('');
    setShowSearch(false);
    setShowGroupMembers(false);
  };

  const handleDeleteChat = async () => {
    setShowDeleteChatConfirm(true);
  };

  const confirmDeleteChat = async () => {
    try {
      await axios.delete(`http://localhost:3000/api/messages/${selectedUser.id}`);
      
      // Notify the other user (and ourselves if multiple devices)
      socket.emit('chat_deleted', { senderId: currentUser.id, receiverId: selectedUser.id });
      
      // Close the current chat view
      setSelectedUser(null);
      showNotification({ title: 'Chat Deleted', message: 'All messages in this conversation have been removed.', type: 'info' });
    } catch (err) {
      console.error('Failed to delete chat', err);
      showNotification({ title: 'Error', message: 'Failed to delete chat. Please try again.', type: 'error' });
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4, ease: [0.25, 0.8, 0.25, 1] }}
      className={styles.mainContainer}
    >
      <ContactList 
        socket={socket}
        selectedUser={selectedUser} 
        onSelectUser={handleSelectUser} 
        onlineUsers={onlineUsers}
        typingUsers={typingUsers}
        onOpenSettings={() => {
          setShowSettings(true);
          setSelectedUser(null);
        }}
      />
      
      <div className={`${styles.chatContainer} ${(!selectedUser && !showSettings) ? styles.hideOnMobile : ''}`}>
        <AnimatePresence mode="wait">
          {showSettings ? (
            <motion.div
              key="settings"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              style={{ width: '100%', height: '100%' }}
            >
              <SettingsView onClose={() => setShowSettings(false)} />
            </motion.div>
          ) : selectedUser ? (
            <motion.div
              key="chat"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}
            >
              <ChatHeader 
                user={selectedUser} 
                isOnline={onlineUsers.includes(selectedUser.id.toString())}
                isTyping={selectedUser && typingUsers.has(selectedUser.id.toString())}
                onBack={() => setSelectedUser(null)} 
                onDeleteChat={handleDeleteChat}
                showSearch={showSearch}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                onToggleSearch={() => {
                  setShowSearch(!showSearch);
                  if (showSearch) setSearchQuery('');
                }}
                onOpenGroupMembers={() => setShowGroupMembers(true)}
              />
              <MessageList 
                socket={socket} 
                selectedUser={selectedUser} 
                isTyping={selectedUser && typingUsers.has(selectedUser.id.toString())}
                onEditMessage={setEditingMessage}
                searchQuery={searchQuery}
                optimisticMessage={optimisticMessage}
              />
              <ChatInput 
                socket={socket}
                selectedUser={selectedUser}
                isRecording={isRecording}
                setIsRecording={setIsRecording}
                editingMessage={editingMessage}
                setEditingMessage={setEditingMessage}
                onOptimisticMessage={setOptimisticMessage}
              />
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className={styles.noChatSelected}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.1, duration: 0.3 }}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}
              >
                <div style={{ width: 80, height: 80, borderRadius: '50%', background: 'rgba(0, 255, 136, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--accent-color)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                </div>
                <h3>Select a contact to start messaging</h3>
                <p style={{ color: 'var(--text-muted)', marginTop: 8, fontSize: 14 }}>Experience antigravity messaging.</p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <ConfirmModal 
        isOpen={showDeleteChatConfirm}
        onClose={() => setShowDeleteChatConfirm(false)}
        onConfirm={confirmDeleteChat}
        title="Delete Entire Chat?"
        message={`Are you sure you want to delete all messages with ${selectedUser?.username || 'this user'}? This cannot be undone.`}
        confirmText="Delete Chat"
        cancelText="Cancel"
        isDanger={true}
      />

      <GroupMembersDrawer
        isOpen={showGroupMembers}
        onClose={() => setShowGroupMembers(false)}
        group={selectedUser}
        onGroupUpdated={(updated) => setSelectedUser(updated)}
      />
    </motion.div>
  );
};

export default ChatLayout;
