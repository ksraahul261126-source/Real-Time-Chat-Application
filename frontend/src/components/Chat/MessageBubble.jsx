import React, { useState, useRef, useEffect } from 'react';
import { Check, CheckCheck, FileText, MapPin, Edit2, Trash2, Ban, MoreVertical, Download } from 'lucide-react';
import styles from './MessageBubble.module.css';
import VoiceNotePlayer from './VoiceNotePlayer';

const getSenderColor = (name) => {
  if (!name) return '#00c853';
  const colors = ['#00c853', '#00b0ff', '#ff9100', '#ff5252', '#e040fb', '#1de9b6', '#ffd600', '#7c4dff'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
};

const MessageBubble = ({ text, isSent, timestamp, status, attachmentUrl, attachmentType, chatColor, isEdited, isDeleted, onEdit, onDelete, searchQuery, isGroup, senderName, senderAvatar }) => {
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowMenu(false);
      }
    };
    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showMenu]);

  if (isDeleted || text === 'This message was deleted') {
    return (
      <div className={`${styles.bubbleWrapper} ${isSent ? styles.sentWrapper : styles.receivedWrapper}`}>
        <div className={`${styles.bubble} ${isSent ? styles.sent : styles.received}`} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
          <p className={styles.text} style={{ fontStyle: 'italic', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Ban size={14} /> This message was deleted
          </p>
          <div className={styles.meta}>
            <span className={styles.timestamp}>{timestamp}</span>
          </div>
        </div>
      </div>
    );
  }

  const renderHighlightedText = (content, query) => {
    if (!query || !content) return content;
    const parts = content.split(new RegExp(`(${query})`, 'gi'));
    return parts.map((part, index) => 
      part.toLowerCase() === query.toLowerCase() ? (
        <span key={index} className={styles.highlightText}>{part}</span>
      ) : (
        part
      )
    );
  };

  return (
    <div className={`${styles.bubbleWrapper} ${isSent ? styles.sentWrapper : styles.receivedWrapper}`}>
      <div 
        className={`${styles.bubble} ${isSent ? styles.sent : styles.received}`}
        style={isSent && chatColor ? { background: chatColor } : {}}
      >
        {!isSent && isGroup && senderName && (
          <div className={styles.groupSenderHeader}>
            {senderAvatar && <img src={senderAvatar} alt="" className={styles.groupSenderAvatar} />}
            <span className={styles.groupSenderName} style={{ color: getSenderColor(senderName) }}>
              {senderName}
            </span>
          </div>
        )}

        {attachmentType === 'image' && (
          <img src={attachmentUrl} alt="Attachment" className={styles.attachmentImage} />
        )}
        
        {attachmentType === 'video' && (
          <video src={attachmentUrl} controls className={styles.attachmentVideo} />
        )}

        {attachmentType === 'audio' && (
          <VoiceNotePlayer src={attachmentUrl} onDelete={onDelete} isSent={isSent} />
        )}
        
        {attachmentType === 'document' && (
          <a href={attachmentUrl} target="_blank" rel="noopener noreferrer" className={styles.attachmentDoc}>
            <FileText size={20} />
            <span>Document File</span>
          </a>
        )}

        {attachmentType === 'location' && (
          <a href={attachmentUrl} target="_blank" rel="noopener noreferrer" className={styles.attachmentLocation}>
            <MapPin size={20} />
            <span>View Location</span>
          </a>
        )}

        {text && <p className={styles.text}>{renderHighlightedText(text, searchQuery)}</p>}
        
        <div className={styles.meta}>
          {Boolean(isEdited) && <span className={styles.editedBadge}>(edited)</span>}
          <span className={styles.timestamp}>{timestamp}</span>
          {isSent && (
            <span className={styles.receipt}>
              {status === 'sent' && <Check size={18} className={styles.grayTick} />}
              {status === 'delivered' && <CheckCheck size={18} className={styles.grayTick} />}
              {status === 'read' && <CheckCheck size={18} className={styles.blueTick} />}
            </span>
          )}

          {attachmentType !== 'audio' && (
            <div className={styles.menuWrapper} ref={menuRef}>
              <button 
                type="button" 
                className={styles.dotsBtn} 
                onClick={() => setShowMenu(prev => !prev)}
                title="Message options"
              >
                <MoreVertical size={14} />
              </button>

              {showMenu && (
                <div className={styles.dropdownMenu}>
                  {isSent && text && !attachmentType && onEdit && (
                    <button 
                      type="button" 
                      className={styles.menuItem} 
                      onClick={() => {
                        setShowMenu(false);
                        onEdit();
                      }}
                    >
                      <Edit2 size={14} />
                      <span>Edit message</span>
                    </button>
                  )}
                  {attachmentUrl && attachmentType !== 'audio' && attachmentType !== 'location' && (
                    <a 
                      href={attachmentUrl} 
                      download 
                      className={styles.menuItem}
                      onClick={() => setShowMenu(false)}
                      target="_blank" 
                      rel="noopener noreferrer"
                    >
                      <Download size={14} />
                      <span>Download</span>
                    </a>
                  )}
                  {onDelete && (
                    <button 
                      type="button" 
                      className={styles.menuItemDelete} 
                      onClick={() => {
                        setShowMenu(false);
                        onDelete();
                      }}
                    >
                      <Trash2 size={14} />
                      <span>Delete message</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;

