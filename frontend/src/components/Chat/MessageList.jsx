import React, { useEffect, useRef, useState, useContext } from 'react';
import axios from 'axios';
import { motion } from 'framer-motion';
import MessageBubble from './MessageBubble';
import { AuthContext } from '../../context/AuthContext';
import ConfirmModal from '../UI/ConfirmModal';
import styles from './MessageList.module.css';

const MessageList = ({ socket, selectedUser, isTyping, onEditMessage, searchQuery, optimisticMessage }) => {
  const [messages, setMessages] = useState([]);
  const [messageToDelete, setMessageToDelete] = useState(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const bottomRef = useRef(null);
  const containerRef = useRef(null);
  const { currentUser, token } = useContext(AuthContext);
  const shouldScrollBottomRef = useRef(true);

  useEffect(() => {
    if (optimisticMessage) {
      shouldScrollBottomRef.current = true;
      setMessages((prev) => {
        if (prev.some(m => m.id === optimisticMessage.id || (m.tempId && m.tempId === optimisticMessage.tempId))) return prev;
        return [...prev, optimisticMessage];
      });
    }
  }, [optimisticMessage]);

  // Filter messages based on search query (case-insensitive)
  const filteredMessages = searchQuery?.trim()
    ? messages.filter(msg => 
        msg.text && 
        msg.text.toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
    : messages;

  useEffect(() => {
    if (!selectedUser) return;
    setHasMore(true);
    shouldScrollBottomRef.current = true;
    
    // Fetch initial messages with limit 50
    const queryUrl = selectedUser.is_group
      ? `http://localhost:3000/api/messages/${selectedUser.id}?limit=50&is_group=true`
      : `http://localhost:3000/api/messages/${selectedUser.id}?limit=50`;

    axios.get(queryUrl, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => {
        setMessages(res.data);
      })
      .catch(err => console.error(err));
  }, [selectedUser, token]);

  const handleScroll = async (e) => {
    const container = e.target;
    if (container.scrollTop === 0 && hasMore && !isLoadingMore && messages.length > 0) {
      setIsLoadingMore(true);
      const oldestMessageId = messages[0].id;
      const prevScrollHeight = container.scrollHeight;
      
      try {
        const queryUrl = selectedUser.is_group
          ? `http://localhost:3000/api/messages/${selectedUser.id}?limit=50&beforeId=${oldestMessageId}&is_group=true`
          : `http://localhost:3000/api/messages/${selectedUser.id}?limit=50&beforeId=${oldestMessageId}`;

        const res = await axios.get(queryUrl, {
          headers: { Authorization: `Bearer ${token}` }
        });
        
        if (res.data.length > 0) {
          shouldScrollBottomRef.current = false;
          setMessages(prev => [...res.data, ...prev]);
          setTimeout(() => {
            if (containerRef.current) {
              const newScrollHeight = containerRef.current.scrollHeight;
              containerRef.current.scrollTop = newScrollHeight - prevScrollHeight;
            }
          }, 0);
        } else {
          setHasMore(false);
        }
      } catch (err) {
        console.error('Failed to load older messages', err);
      } finally {
        setIsLoadingMore(false);
      }
    }
  };

  useEffect(() => {
    if (!socket) return;

    const handleReceiveMessage = (newMessage) => {
      const sId = newMessage.sender_id ?? newMessage.senderId;
      const rId = newMessage.receiver_id ?? newMessage.receiverId;
      const gId = newMessage.group_id ?? newMessage.groupId;

      const isIncomingGroupMsg = Boolean(newMessage.is_group || gId || (typeof rId === 'string' && rId.startsWith('group_')));

      let isForCurrentChat = false;
      if (selectedUser.is_group) {
        if (isIncomingGroupMsg) {
          const currentGId = Number(selectedUser.group_id || selectedUser.id?.toString().replace('group_', ''));
          const incomingGId = Number(gId || rId?.toString().replace('group_', ''));
          isForCurrentChat = currentGId === incomingGId;
        }
      } else {
        if (!isIncomingGroupMsg) {
          isForCurrentChat = (Number(sId) === Number(selectedUser.id) && Number(rId) === Number(currentUser?.id)) ||
                             (Number(sId) === Number(currentUser?.id) && Number(rId) === Number(selectedUser.id));
        }
      }

      if (isForCurrentChat) {
        shouldScrollBottomRef.current = true;
        setMessages((prev) => {
          if (prev.some(m => Number(m.id) === Number(newMessage.id))) return prev;
          const hasTemp = prev.some(m => m.id?.toString().startsWith('temp-') && m.text === newMessage.text);
          const formattedMsg = {
            id: newMessage.id,
            sender_id: sId,
            receiver_id: rId,
            group_id: gId,
            text: newMessage.text,
            timestamp: newMessage.timestamp,
            status: newMessage.status,
            attachment_url: newMessage.attachment_url ?? newMessage.attachmentUrl,
            attachment_type: newMessage.attachment_type ?? newMessage.attachmentType,
            sender_name: newMessage.sender_name ?? newMessage.senderName,
            sender_phone: newMessage.sender_phone ?? newMessage.senderPhone,
            sender_avatar: newMessage.sender_avatar ?? newMessage.senderAvatar
          };
          if (hasTemp) {
            return prev.map(m => (m.id?.toString().startsWith('temp-') && m.text === newMessage.text) ? { ...formattedMsg, sender_name: m.sender_name || formattedMsg.sender_name, sender_avatar: m.sender_avatar || formattedMsg.sender_avatar } : m);
          }
          return [...prev, formattedMsg];
        });
      }
    };

    const handleMessageDelivered = (data) => {
      setMessages((prev) => prev.map(msg => 
        msg.status !== 'read' ? { ...msg, status: 'delivered' } : msg
      ));
    };

    const handleMessagesWereRead = (data) => {
      setMessages((prev) => prev.map(msg => ({ ...msg, status: 'read' })));
    };

    const handleChatWasDeleted = (data) => {
      setMessages([]);
    };

    const handleMessageEdited = (data) => {
      setMessages(prev => prev.map(msg => 
        Number(msg.id) === Number(data.messageId) ? { ...msg, text: data.text, is_edited: true } : msg
      ));
    };

    const handleMessageDeleted = (data) => {
      setMessages(prev => prev.filter(msg => Number(msg.id) !== Number(data.messageId)));
    };

    socket.on('receive_message', handleReceiveMessage);
    socket.on('message_delivered', handleMessageDelivered);
    socket.on('messages_were_read', handleMessagesWereRead);
    socket.on('chat_was_deleted', handleChatWasDeleted);
    socket.on('message_edited', handleMessageEdited);
    socket.on('message_deleted', handleMessageDeleted);

    return () => {
      socket.off('receive_message', handleReceiveMessage);
      socket.off('message_delivered', handleMessageDelivered);
      socket.off('messages_were_read', handleMessagesWereRead);
      socket.off('chat_was_deleted', handleChatWasDeleted);
      socket.off('message_edited', handleMessageEdited);
      socket.off('message_deleted', handleMessageDeleted);
    };
  }, [socket, selectedUser, currentUser.id]);

  useEffect(() => {
    const handleFocus = () => {
      if (socket && selectedUser) {
        socket.emit('mark_messages_read', {
          senderId: selectedUser.id,
          receiverId: currentUser.id
        });
      }
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [socket, selectedUser, currentUser.id]);

  useEffect(() => {
    if (shouldScrollBottomRef.current || isTyping) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isTyping]);

  const handleDeleteMessage = (messageId) => {
    setMessageToDelete(messageId);
  };

  return (
    <div className={styles.messageListContainer} ref={containerRef} onScroll={handleScroll}>
      <div className={styles.messageList}>
        {isLoadingMore && (
          <div style={{ textAlign: 'center', padding: '8px', fontSize: '12px', color: 'var(--text-secondary)' }}>
            Loading older messages...
          </div>
        )}
        {searchQuery?.trim() && filteredMessages.length === 0 ? (
          <div className={styles.noSearchMatches}>
            <h4>No matches found</h4>
            <p>No messages containing "{searchQuery}" were found in this chat.</p>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const isSent = msg.sender_id === currentUser.id;
            const time = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
              >
                <MessageBubble 
                  text={msg.text} 
                  isSent={isSent} 
                  timestamp={time}
                  status={msg.status}
                  attachmentUrl={msg.attachment_url}
                  attachmentType={msg.attachment_type}
                  chatColor={currentUser?.chat_color}
                  isEdited={msg.is_edited}
                  isDeleted={msg.is_deleted}
                  onEdit={() => onEditMessage({ id: msg.id, text: msg.text })}
                  onDelete={() => handleDeleteMessage(msg.id)}
                  searchQuery={searchQuery}
                  isGroup={Boolean(selectedUser?.is_group)}
                  senderName={msg.sender_name || msg.sender_phone || (msg.sender_id !== currentUser.id ? `Member ${msg.sender_id}` : '')}
                  senderAvatar={msg.sender_avatar}
                />
              </motion.div>
            );
          })
        )}
        {isTyping && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className={styles.typingBubbleContainer}
          >
            <img
              src={selectedUser?.profile_picture || `https://randomuser.me/api/portraits/${selectedUser?.gender === 'female' ? 'women' : 'men'}/${(selectedUser?.id || 0) % 100}.jpg`}
              alt="Typing Avatar"
              className={styles.typingAvatar}
            />
            <div className={styles.typingBubble}>
              <span className={styles.dot}></span>
              <span className={styles.dot}></span>
              <span className={styles.dot}></span>
            </div>
          </motion.div>
        )}
        <div ref={bottomRef} />
      </div>

      <ConfirmModal 
        isOpen={Boolean(messageToDelete)}
        onClose={() => setMessageToDelete(null)}
        onConfirm={() => {
          if (messageToDelete) {
            setMessages(prev => prev.filter(msg => Number(msg.id) !== Number(messageToDelete)));
            socket.emit('delete_message', { messageId: messageToDelete, receiverId: selectedUser?.id });
            setMessageToDelete(null);
          }
        }}
        title="Delete Message?"
        message="Are you sure you want to delete this message? It will be permanently removed for everyone in this chat."
        confirmText="Delete"
        cancelText="Cancel"
        isDanger={true}
      />
    </div>
  );
};

export default MessageList;
