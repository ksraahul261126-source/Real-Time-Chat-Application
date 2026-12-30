import React, { useState, useRef, useContext, useEffect } from 'react';
import axios from 'axios';
import { Paperclip, Smile, Mic, Send, Camera, MapPin, X, Clock } from 'lucide-react';
import EmojiPicker, { Theme } from 'emoji-picker-react';
import { AuthContext } from '../../context/AuthContext';
import { NotificationContext } from '../../context/NotificationContext';
import styles from './ChatInput.module.css';
import VoiceRecorder from '../VoiceRecorder/VoiceRecorder';

const ChatInput = ({ socket, selectedUser, editingMessage, setEditingMessage, onOptimisticMessage }) => {
  const [message, setMessage] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() => {
    const d = new Date(Date.now() + 5 * 60000);
    return d.toISOString().slice(0, 16);
  });
  const { currentUser, token } = useContext(AuthContext);
  const { showNotification } = useContext(NotificationContext);
  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const emojiPickerRef = useRef(null);

  useEffect(() => {
    if (editingMessage) {
      setMessage(editingMessage.text);
    }
  }, [editingMessage]);

  useEffect(() => {
    return () => {
      clearTimeout(typingTimeoutRef.current);
      if (isTypingRef.current && socket && selectedUser && currentUser) {
        isTypingRef.current = false;
        socket.emit('typing_stop', { senderId: currentUser.id, receiverId: selectedUser.id });
      }
    };
  }, [selectedUser, socket, currentUser]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target)) {
        setShowEmojiPicker(false);
      }
    };

    if (showEmojiPicker) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showEmojiPicker]);

  const uploadAttachment = async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await axios.post('http://localhost:3000/api/messages/upload', formData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      return res.data.url;
    } catch (err) {
      console.error('Failed to upload file', err);
      return null;
    }
  };



  const handleEmojiClick = (emojiObject) => {
    setMessage((prev) => prev + emojiObject.emoji);
    if (socket && selectedUser && currentUser) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        socket.emit('typing_start', { senderId: currentUser.id, receiverId: selectedUser.id });
      }
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        isTypingRef.current = false;
        if (socket && selectedUser) {
          socket.emit('typing_stop', { senderId: currentUser.id, receiverId: selectedUser.id });
        }
      }, 2000);
    }
  };

  const handleMessageChange = (e) => {
    const val = e.target.value;
    setMessage(val);
    if (socket && selectedUser && currentUser) {
      if (!val.trim()) {
        clearTimeout(typingTimeoutRef.current);
        if (isTypingRef.current) {
          isTypingRef.current = false;
          socket.emit('typing_stop', { senderId: currentUser.id, receiverId: selectedUser.id });
        }
        return;
      }
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        socket.emit('typing_start', { senderId: currentUser.id, receiverId: selectedUser.id });
      }
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        isTypingRef.current = false;
        if (socket && selectedUser) {
          socket.emit('typing_stop', { senderId: currentUser.id, receiverId: selectedUser.id });
        }
      }, 2000);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if ((!message.trim() && !attachment) || !selectedUser) return;

    if (isTypingRef.current && socket && selectedUser && currentUser) {
      clearTimeout(typingTimeoutRef.current);
      isTypingRef.current = false;
      socket.emit('typing_stop', { senderId: currentUser.id, receiverId: selectedUser.id });
    }

    let attachmentUrl = null;
    let attachmentType = null;

    if (attachment) {
      attachmentUrl = await uploadAttachment(attachment.file);
      attachmentType = attachment.type;
    }

    if (editingMessage) {
      socket.emit('edit_message', {
        messageId: editingMessage.id,
        text: message,
        receiverId: selectedUser.id
      });
      setEditingMessage(null);
    } else {
      const newMsg = {
        senderId: currentUser.id,
        receiverId: selectedUser.id,
        text: message,
        attachmentUrl,
        attachmentType,
        is_group: Boolean(selectedUser.is_group),
        group_id: selectedUser.group_id || null
      };

      if (onOptimisticMessage) {
        onOptimisticMessage({
          id: `temp-${Date.now()}`,
          tempId: `temp-${Date.now()}`,
          sender_id: currentUser.id,
          receiver_id: selectedUser.id,
          group_id: selectedUser.group_id || null,
          text: message,
          status: 'sent',
          attachment_url: attachmentUrl,
          attachment_type: attachmentType,
          timestamp: new Date().toISOString(),
          sender_name: currentUser?.name || currentUser?.phoneNumber,
          sender_avatar: currentUser?.profile_picture
        });
      }

      socket.emit('send_message', newMsg);
    }
    
    setMessage('');
    setAttachment(null);
    setShowEmojiPicker(false);
  };

  const handleAudioUploaded = (audioUrl, durationText) => {
    if (!selectedUser) return;
    const newMsg = {
      senderId: currentUser.id,
      receiverId: selectedUser.id,
      text: `Voice note (${durationText})`,
      attachmentUrl: audioUrl,
      attachmentType: 'audio',
      is_group: Boolean(selectedUser.is_group),
      group_id: selectedUser.group_id || null
    };
    if (onOptimisticMessage) {
      onOptimisticMessage({
        id: `temp-${Date.now()}`,
        tempId: `temp-${Date.now()}`,
        sender_id: currentUser.id,
        receiver_id: selectedUser.id,
        group_id: selectedUser.group_id || null,
        text: `Voice note (${durationText})`,
        status: 'sent',
        attachment_url: audioUrl,
        attachment_type: 'audio',
        timestamp: new Date().toISOString(),
        sender_name: currentUser?.name || currentUser?.phoneNumber,
        sender_avatar: currentUser?.profile_picture
      });
    }
    socket.emit('send_message', newMsg);
  };

  const handleScheduleMessage = async () => {
    if (!message.trim() || !selectedUser || !scheduleDate) return;
    try {
      await axios.post('http://localhost:3000/api/messages/schedule', {
        receiverId: selectedUser.id,
        text: message,
        scheduledAt: new Date(scheduleDate).toISOString()
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      showNotification({ title: 'Message Scheduled', message: `Your message is scheduled for delivery on ${new Date(scheduleDate).toLocaleString()}!`, type: 'success' });
      setMessage('');
      setShowScheduleModal(false);
      setShowEmojiPicker(false);
    } catch (err) {
      console.error("Failed to schedule message", err);
      showNotification({ title: 'Scheduling Failed', message: 'Failed to schedule message. Please check backend connection.', type: 'error' });
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      let type = 'document';
      if (file.type.startsWith('image/')) type = 'image';
      else if (file.type.startsWith('video/')) type = 'video';
      
      setAttachment({ file, type, name: file.name });
    }
  };

  const handleLocation = () => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition((position) => {
        const { latitude, longitude } = position.coords;
        const mapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
        
        socket.emit('send_message', {
          senderId: currentUser.id,
          receiverId: selectedUser.id,
          text: 'Shared Location',
          attachmentUrl: mapsUrl,
          attachmentType: 'location'
        });
      }, (error) => {
        showNotification({ title: 'Location Error', message: 'Error getting your location. Please check browser permissions.', type: 'error' });
      });
    } else {
      showNotification({ title: 'Unsupported', message: 'Geolocation is not supported by your browser.', type: 'error' });
    }
  };

  return (
    <div className={styles.inputContainer}>
      {showScheduleModal && (
        <div className={styles.scheduleModal}>
          <h4>Schedule Message Delivery</h4>
          <input 
            type="datetime-local" 
            className={styles.scheduleInput}
            value={scheduleDate}
            onChange={(e) => setScheduleDate(e.target.value)}
          />
          <div className={styles.scheduleActions}>
            <button type="button" className={styles.scheduleCancelBtn} onClick={() => setShowScheduleModal(false)}>Cancel</button>
            <button type="button" className={styles.scheduleConfirmBtn} onClick={handleScheduleMessage} disabled={!message.trim()}>Schedule</button>
          </div>
        </div>
      )}
      {editingMessage && (
        <div className={styles.editingBanner}>
          <span>Editing message...</span>
          <button onClick={() => { setEditingMessage(null); setMessage(''); }}><X size={16} /></button>
        </div>
      )}

      {attachment && (
        <div className={styles.attachmentPreview}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {attachment.previewUrl && (
              attachment.type === 'image' ? (
                <img src={attachment.previewUrl} alt="preview" style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 4 }} />
              ) : (
                <video src={attachment.previewUrl} style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 4 }} />
              )
            )}
            <span>{attachment.name}</span>
          </div>
          <button type="button" onClick={() => setAttachment(null)}><X size={16} /></button>
        </div>
      )}
      <form className={styles.inputArea} onSubmit={handleSend}>
        <div className={styles.actions}>
          <div className={styles.emojiWrapper} ref={emojiPickerRef}>
            <button 
              type="button" 
              className={`${styles.iconButton} ${showEmojiPicker ? styles.iconButtonActive : ''}`}
              onClick={() => setShowEmojiPicker((prev) => !prev)}
              title="Add Emoji"
            >
              <Smile size={24} />
            </button>
            {showEmojiPicker && (
              <div className={styles.emojiPickerContainer}>
                <EmojiPicker 
                  onEmojiClick={handleEmojiClick} 
                  theme={Theme.DARK}
                  lazyLoadEmojis={true}
                />
              </div>
            )}
          </div>
          <button type="button" className={styles.iconButton} onClick={() => fileInputRef.current?.click()} title="Attach File">
            <Paperclip size={24} />
          </button>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            style={{ display: 'none' }} 
          />
        </div>
        
        <input 
          type="text" 
          placeholder="Type a message" 
          className={styles.textField}
          value={message}
          onChange={handleMessageChange}
        />
        
        <div className={styles.actions}>
          <button type="button" className={styles.iconButton} title="Camera">
            <Camera size={24} />
          </button>
          <button type="button" className={styles.iconButton} onClick={handleLocation} title="Share Location">
            <MapPin size={24} />
          </button>
          <button type="button" className={styles.iconButton} onClick={() => setShowScheduleModal(prev => !prev)} title="Schedule Message">
            <Clock size={24} />
          </button>
          {message.trim() || attachment ? (
            <button type="submit" className={styles.sendButton}>
              <Send size={24} />
            </button>
          ) : (
            <VoiceRecorder onAudioUploaded={handleAudioUploaded} token={token} />
          )}
        </div>
      </form>

    </div>
  );
};

export default ChatInput;
