import { useEffect, useState, useContext } from 'react';
import axios from 'axios';
import { LogOut, Settings, Search, X, Users } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { AuthContext } from '../../context/AuthContext';
import CreateGroupModal from './CreateGroupModal';
import styles from './ContactList.module.css';

const ContactList = ({ socket, selectedUser, onSelectUser, onlineUsers = [], typingUsers = new Set(), onOpenSettings }) => {
  const [contacts, setContacts] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const { currentUser, token, logout } = useContext(AuthContext);

  const fetchActiveContacts = async () => {
    try {
      const [usersRes, groupsRes] = await Promise.all([
        axios.get('http://localhost:3000/api/users/active', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('http://localhost:3000/api/groups', { headers: { Authorization: `Bearer ${token}` } })
      ]);
      const combined = [...(groupsRes.data || []), ...(usersRes.data || [])];
      setContacts(combined);
    } catch (err) {
      console.error("Failed to fetch active contacts and groups", err);
    }
  };

  useEffect(() => {
    if (token) {
      fetchActiveContacts();
    }
  }, [token]);

  useEffect(() => {
    if (!socket) return;
    const handleNewGroup = (newGroup) => {
      setContacts((prev) => {
        if (prev.some(c => c.id === newGroup.id)) return prev;
        return [newGroup, ...prev];
      });
      if (socket.emit && newGroup.group_id) {
        socket.emit('join_conversation_room', `group_${newGroup.group_id}`);
      }
    };
    const handleGroupUpdated = (updatedGroup) => {
      setContacts((prev) => prev.map(c => c.id === updatedGroup.id ? { ...c, ...updatedGroup } : c));
    };
    const handleReceiveMessage = (newMessage) => {
      setContacts((prev) => {
        const isGroup = newMessage.is_group || (newMessage.receiver_id && newMessage.receiver_id.toString().startsWith('group_')) || newMessage.group_id;
        const targetId = isGroup ? `group_${newMessage.group_id || parseInt(newMessage.receiver_id.toString().replace('group_', ''))}` : (Number(newMessage.sender_id) === Number(currentUser?.id) ? newMessage.receiver_id : newMessage.sender_id);

        const existingIndex = prev.findIndex(c => c.id === targetId || (isGroup && c.group_id === newMessage.group_id));
        if (existingIndex !== -1) {
          const updatedContact = {
            ...prev[existingIndex],
            last_message: newMessage.text,
            last_message_time: newMessage.timestamp
          };
          const rest = prev.filter((_, idx) => idx !== existingIndex);
          return [updatedContact, ...rest];
        } else {
          fetchActiveContacts();
          return prev;
        }
      });
    };
    const handleGroupLeft = (leftData) => {
      setContacts((prev) => prev.filter(c => c.id !== leftData.groupId && Number(c.group_id) !== Number(leftData.numericGroupId || leftData.groupId?.replace('group_', ''))));
      if (selectedUser && (selectedUser.id === leftData.groupId || Number(selectedUser.group_id) === Number(leftData.numericGroupId))) {
        onSelectUser(null);
      }
    };
    window.onGroupLeft = (groupId) => {
      handleGroupLeft({ groupId, numericGroupId: groupId?.replace('group_', '') });
    };
    socket.on('new_group_created', handleNewGroup);
    socket.on('group_updated', handleGroupUpdated);
    socket.on('receive_message', handleReceiveMessage);
    socket.on('group_left', handleGroupLeft);
    return () => {
      socket.off('new_group_created', handleNewGroup);
      socket.off('group_updated', handleGroupUpdated);
      socket.off('receive_message', handleReceiveMessage);
      socket.off('group_left', handleGroupLeft);
      delete window.onGroupLeft;
    };
  }, [socket, currentUser, selectedUser]);

  const handleSearch = async (e) => {
    const query = e.target.value;
    setSearchQuery(query);
    
    if (query.trim() === '') {
      setIsSearching(false);
      fetchActiveContacts();
      return;
    }

    setIsSearching(true);
    try {
      const res = await axios.get(`http://localhost:3000/api/users/search?q=${query}`);
      setContacts(res.data);
    } catch (err) {
      console.error("Failed to search users", err);
    }
  };

  const clearSearch = () => {
    setSearchQuery('');
    setIsSearching(false);
    fetchActiveContacts();
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.05
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, x: -10 },
    show: { opacity: 1, x: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
  };

  return (
    <div className={styles.sidebar}>
      <div className={styles.header}>
        <div className={styles.currentUser} onClick={onOpenSettings} style={{ cursor: 'pointer' }}>
          <img 
            src={currentUser?.profile_picture || `https://randomuser.me/api/portraits/${currentUser?.gender === 'female' ? 'women' : 'men'}/${(currentUser?.id || 0) % 100}.jpg`} 
            alt="My Avatar" 
            className={styles.avatar}
          />
          <div className={styles.userInfo}>
            <h4>{currentUser?.name}</h4>
            <span>{currentUser?.phoneNumber}</span>
          </div>
        </div>
        <div className={styles.headerActions}>
          <button 
            onClick={() => setShowCreateGroupModal(true)} 
            className={styles.iconButton} 
            aria-label="Create Group Chat"
            title="Create Group Chat"
          >
            <Users size={20} />
          </button>
          <button onClick={onOpenSettings} className={styles.iconButton} aria-label="Settings" title="Settings">
            <Settings size={20} />
          </button>
          <button onClick={logout} className={styles.logoutButton} aria-label="Logout" title="Logout">
            <LogOut size={20} />
          </button>
        </div>
      </div>

      <div className={styles.searchBar}>
        <div className={styles.searchInputWrapper}>
          <Search size={18} className={styles.searchIcon} />
          <input 
            type="text" 
            placeholder="Search or start new chat" 
            value={searchQuery}
            onChange={handleSearch}
          />
          {searchQuery && (
            <button className={styles.clearSearch} onClick={clearSearch}>
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      <motion.div 
        className={styles.contactList}
        variants={containerVariants}
        initial="hidden"
        animate="show"
      >
        <AnimatePresence>
          {contacts.length === 0 ? (
            <motion.p 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className={styles.noContacts}
            >
              {isSearching ? 'No users found matching your search.' : 'No active chats. Search for a user to start chatting!'}
            </motion.p>
          ) : (
            contacts.map(contact => {
              const isOnline = onlineUsers?.includes(contact.id.toString());
              const isTyping = typingUsers?.has(contact.id.toString());
              return (
                <motion.div 
                  variants={itemVariants}
                  layout
                  key={contact.id} 
                  className={`${styles.contactItem} ${selectedUser?.id === contact.id ? styles.active : ''}`}
                  onClick={() => onSelectUser(contact)}
                >
                  <div className={styles.avatarWrapper}>
                    <img 
                      src={contact.is_group 
                        ? (contact.profile_picture || 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=150&q=80') 
                        : (contact.profile_picture || `https://randomuser.me/api/portraits/${contact.gender === 'female' ? 'women' : 'men'}/${(contact.id || 0) % 100}.jpg`)} 
                      alt="Avatar" 
                      className={styles.contactAvatar}
                    />
                    {!contact.is_group && isOnline && <span className={styles.onlineDot}></span>}
                  </div>
                  <div className={styles.contactInfo}>
                    <h4>{contact.name || contact.phone_number}</h4>
                    {isTyping ? (
                      <p className={styles.typingIndicator}>typing...</p>
                    ) : (
                      <p>{contact.description || 'Hey there! I am using Chat.'}</p>
                    )}
                  </div>
                </motion.div>
              );
            })
          )}
        </AnimatePresence>
      </motion.div>

      <CreateGroupModal
        isOpen={showCreateGroupModal}
        onClose={() => setShowCreateGroupModal(false)}
        onGroupCreated={(newGroup) => {
          setContacts((prev) => [newGroup, ...prev.filter(c => c.id !== newGroup.id)]);
          onSelectUser(newGroup);
          if (socket && newGroup.group_id) {
            socket.emit('join_conversation_room', `group_${newGroup.group_id}`);
          }
        }}
      />
    </div>
  );
};

export default ContactList;
