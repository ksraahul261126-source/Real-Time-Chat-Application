import React from 'react';
import { MoreVertical, Phone, Video, ArrowLeft, Trash2, Search, X, Users } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import styles from './ChatHeader.module.css';

const ChatHeader = ({ user, isOnline, isTyping, onBack, onDeleteChat, showSearch, searchQuery, setSearchQuery, onToggleSearch, onOpenGroupMembers }) => {
  return (
    <div className={styles.headerWrapper}>
      <header className={styles.header}>
        <div 
          className={styles.userInfo} 
          onClick={user?.is_group ? onOpenGroupMembers : undefined}
          style={{ cursor: user?.is_group ? 'pointer' : 'default' }}
          title={user?.is_group ? 'Click to view group members & info' : ''}
        >
          <button className={styles.backButton} onClick={(e) => { e.stopPropagation(); onBack(); }} aria-label="Back">
            <ArrowLeft size={20} />
          </button>
          <div className={styles.avatarContainer}>
            <img 
              src={user?.is_group
                ? (user?.profile_picture || 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=150&q=80')
                : (user?.profile_picture || `https://randomuser.me/api/portraits/${user?.gender === 'female' ? 'women' : 'men'}/${(user?.id || 0) % 100}.jpg`)} 
              alt="User Avatar" 
              className={styles.avatar}
            />
            {!user?.is_group && isOnline && <span className={styles.onlineIndicator}></span>}
          </div>
          <div className={styles.userDetails}>
            <h2 className={styles.userName}>{user?.name || user?.phone_number}</h2>
            <span className={`${styles.status} ${isTyping ? styles.typing : user?.is_group ? styles.online : isOnline ? styles.online : styles.offline}`}>
              {isTyping ? 'typing...' : user?.is_group ? (user?.description || user?.phone_number || 'Click here for group info & members') : isOnline ? 'Online' : 'Offline'}
            </span>
          </div>
        </div>
        
        <div className={styles.actions}>
          {user?.is_group && (
            <button 
              className={styles.iconButton} 
              onClick={onOpenGroupMembers} 
              aria-label="View Group Members"
              title="View Group Members"
            >
              <Users size={20} style={{ color: '#00c853' }} />
            </button>
          )}
          <button 
            className={`${styles.iconButton} ${showSearch ? styles.activeSearchIcon : ''}`} 
            onClick={onToggleSearch} 
            aria-label="Search Messages"
            title="Search Messages"
          >
            <Search size={20} />
          </button>
          <button className={styles.iconButton} aria-label="Video Call"><Video size={20} /></button>
          <button className={styles.iconButton} aria-label="Voice Call"><Phone size={20} /></button>
          <button className={styles.iconButton} aria-label="Delete Chat" onClick={onDeleteChat}><Trash2 size={20} /></button>
          <button className={styles.iconButton} aria-label="More Options"><MoreVertical size={20} /></button>
        </div>
      </header>

      <AnimatePresence>
        {showSearch && (
          <motion.div 
            className={styles.searchBarContainer}
            initial={{ height: 0, opacity: 0, y: -10 }}
            animate={{ height: 'auto', opacity: 1, y: 0 }}
            exit={{ height: 0, opacity: 0, y: -10 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
          >
            <div className={styles.searchBarInner}>
              <Search size={16} className={styles.searchIconInput} />
              <input 
                type="text" 
                placeholder="Search messages in this chat..." 
                value={searchQuery || ''}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={styles.searchInput}
                autoFocus
              />
              {searchQuery && (
                <button 
                  className={styles.clearSearchBtn} 
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            {searchQuery && (
              <div className={styles.searchHint}>
                Filtering by "{searchQuery}"
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ChatHeader;

