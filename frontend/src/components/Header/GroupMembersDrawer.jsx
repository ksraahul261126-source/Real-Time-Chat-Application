import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Users, UserPlus, Shield, User, Search, Check } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { NotificationContext } from '../../context/NotificationContext';
import styles from './GroupMembersDrawer.module.css';

const GroupMembersDrawer = ({ isOpen, onClose, group, onGroupUpdated }) => {
  const [participants, setParticipants] = useState(group?.participants || []);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [availableContacts, setAvailableContacts] = useState([]);
  const [selectedToAdd, setSelectedToAdd] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const { token, currentUser } = useContext(AuthContext);
  const { showConfirm, showNotification } = useContext(NotificationContext);

  useEffect(() => {
    if (isOpen && group) {
      setParticipants(group.participants || []);
      setSearchQuery('');
      setShowAddMembers(false);
      setSelectedToAdd([]);
      fetchParticipants();
    }
  }, [isOpen, group]);

  const fetchParticipants = async () => {
    if (!group?.group_id && !group?.id) return;
    const gId = group.group_id || group.id.toString().replace('group_', '');
    try {
      const res = await axios.get(`http://localhost:3000/api/groups/group_${gId}/participants`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setParticipants(res.data || []);
      if (onGroupUpdated) {
        onGroupUpdated({ ...group, participants: res.data || [] });
      }
    } catch (err) {
      console.error('Failed to fetch participants:', err);
    }
  };

  const fetchAvailableContacts = async () => {
    try {
      const res = await axios.get('http://localhost:3000/api/users/search?q=', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const currentIds = new Set(participants.map(p => Number(p.id)));
      const filtered = (res.data || []).filter(c => !currentIds.has(Number(c.id)));
      setAvailableContacts(filtered);
    } catch (err) {
      console.error('Failed to fetch available contacts:', err);
    }
  };

  const handleOpenAdd = () => {
    setShowAddMembers(true);
    setSelectedToAdd([]);
    fetchAvailableContacts();
  };

  const toggleSelectToAdd = (id) => {
    setSelectedToAdd(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleAddSubmit = async () => {
    if (selectedToAdd.length === 0) return;
    const gId = group.group_id || group.id.toString().replace('group_', '');
    setIsLoading(true);
    try {
      const res = await axios.post(
        `http://localhost:3000/api/groups/group_${gId}/participants`,
        { participantIds: selectedToAdd },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data && res.data.success) {
        setParticipants(res.data.participants);
        setShowAddMembers(false);
        setSelectedToAdd([]);
        if (onGroupUpdated) {
          onGroupUpdated({ ...group, participants: res.data.participants });
        }
        showNotification({ title: 'Members Added', message: 'Successfully added new participants to the group.', type: 'success' });
      }
    } catch (err) {
      console.error('Failed to add members:', err);
      showNotification({ title: 'Error', message: err.response?.data?.error || 'Failed to add members', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRemoveMember = (targetId) => {
    showConfirm({
      title: "Remove Participant?",
      message: "Are you sure you want to remove this participant from the group?",
      confirmText: "Remove",
      isDanger: true,
      onConfirm: async () => {
        const gId = group.group_id || group.id.toString().replace('group_', '');
        try {
          const res = await axios.delete(`http://localhost:3000/api/groups/group_${gId}/participants/${targetId}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.data && res.data.success) {
            setParticipants(res.data.participants);
            if (onGroupUpdated) {
              onGroupUpdated({ ...group, participants: res.data.participants });
            }
            showNotification({ title: 'Removed', message: 'Participant removed successfully.', type: 'success' });
          }
        } catch (err) {
          console.error('Failed to remove member:', err);
          showNotification({ title: 'Error', message: err.response?.data?.error || 'Failed to remove member', type: 'error' });
        }
      }
    });
  };

  const handleLeaveGroup = () => {
    showConfirm({
      title: "Leave Group?",
      message: "Are you sure you want to leave this group?",
      confirmText: "Leave Group",
      isDanger: true,
      onConfirm: async () => {
        const gId = group.group_id || group.id.toString().replace('group_', '');
        try {
          const res = await axios.delete(`http://localhost:3000/api/groups/group_${gId}/participants/${currentUser.id}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.data && res.data.success) {
            onClose();
            if (window.onGroupLeft) window.onGroupLeft(group.id);
            showNotification({ title: 'Left Group', message: 'You have left the group.', type: 'info' });
          }
        } catch (err) {
          console.error('Failed to leave group:', err);
          showNotification({ title: 'Error', message: err.response?.data?.error || 'Failed to leave group', type: 'error' });
        }
      }
    });
  };

  if (!isOpen || !group) return null;

  const myRole = participants.find(p => Number(p.id) === Number(currentUser?.id))?.role;
  const amIAdmin = myRole === 'admin';

  const filteredParticipants = participants.filter(p => 
    (p.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (p.phone_number || '').includes(searchQuery)
  );

  return (
    <AnimatePresence>
      <div className={styles.overlay} onClick={onClose}>
        <motion.div 
          className={styles.drawer}
          initial={{ x: '100%', opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: '100%', opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 260 }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className={styles.header}>
            <div className={styles.headerTitle}>
              <Users size={20} className={styles.iconAccent} />
              <h3>Group info & members</h3>
            </div>
            <button className={styles.closeBtn} onClick={onClose} aria-label="Close drawer">
              <X size={20} />
            </button>
          </div>

          {/* Group Banner */}
          <div className={styles.banner}>
            <div className={styles.avatarWrapper}>
              <img 
                src={group.profile_picture || 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=150&q=80'} 
                alt="Group avatar" 
                className={styles.groupAvatar}
              />
            </div>
            <h2 className={styles.groupName}>{group.name}</h2>
            <p className={styles.memberCount}>{participants.length} participants</p>
          </div>

          {/* Action / Add Member Bar */}
          <div className={styles.actionBar}>
            {!showAddMembers ? (
              <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                <button className={styles.addMemberBtn} onClick={handleOpenAdd} style={{ flex: 1 }}>
                  <UserPlus size={18} />
                  <span>Add participant</span>
                </button>
                <button 
                  className={styles.addMemberBtn} 
                  onClick={handleLeaveGroup} 
                  style={{ background: 'rgba(255, 82, 82, 0.15)', color: '#ff5252', border: '1px solid rgba(255, 82, 82, 0.3)', width: 'auto', padding: '0 14px' }}
                  title="Leave Group"
                >
                  <span>Leave group</span>
                </button>
              </div>
            ) : (
              <button className={styles.cancelAddBtn} onClick={() => setShowAddMembers(false)}>
                Back to members list
              </button>
            )}
          </div>

          {/* Body Content */}
          <div className={styles.content}>
            {showAddMembers ? (
              <div className={styles.addMembersSection}>
                <h4>Select contacts to add</h4>
                {availableContacts.length === 0 ? (
                  <p className={styles.emptyMessage}>All your contacts are already in this group.</p>
                ) : (
                  <div className={styles.contactsList}>
                    {availableContacts.map(contact => {
                      const isSelected = selectedToAdd.includes(contact.id);
                      return (
                        <div 
                          key={contact.id} 
                          className={`${styles.memberRow} ${isSelected ? styles.selectedRow : ''}`}
                          onClick={() => toggleSelectToAdd(contact.id)}
                        >
                          <div className={styles.avatarContainer}>
                            <img 
                              src={contact.profile_picture || `https://randomuser.me/api/portraits/${contact.gender === 'female' ? 'women' : 'men'}/${(contact.id || 0) % 100}.jpg`} 
                              alt="Avatar" 
                              className={styles.memberAvatar}
                            />
                            {isSelected && (
                              <div className={styles.checkBadge}>
                                <Check size={12} />
                              </div>
                            )}
                          </div>
                          <div className={styles.memberInfo}>
                            <span className={styles.memberName}>{contact.name || contact.phone_number}</span>
                            <span className={styles.memberPhone}>{contact.phone_number}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {availableContacts.length > 0 && (
                  <button 
                    className={styles.confirmAddBtn}
                    disabled={selectedToAdd.length === 0 || isLoading}
                    onClick={handleAddSubmit}
                  >
                    {isLoading ? 'Adding...' : `✓ Add ${selectedToAdd.length > 0 ? `(${selectedToAdd.length})` : ''} to group`}
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Search Box */}
                <div className={styles.searchWrapper}>
                  <Search size={16} className={styles.searchIcon} />
                  <input 
                    type="text" 
                    placeholder="Search group participants..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={styles.searchInput}
                  />
                </div>

                {/* Participants List */}
                <div className={styles.participantsList}>
                  <div className={styles.sectionHeader}>
                    <span>Participants ({participants.length})</span>
                  </div>
                  {filteredParticipants.length === 0 ? (
                    <p className={styles.emptyMessage}>No members found matching "{searchQuery}"</p>
                  ) : (
                    filteredParticipants.map(member => {
                      const isMe = Number(member.id) === Number(currentUser?.id);
                      const isAdmin = member.role === 'admin';
                      return (
                        <div key={member.id} className={styles.memberRow}>
                          <div className={styles.avatarContainer}>
                            <img 
                              src={member.profile_picture || `https://randomuser.me/api/portraits/${member.gender === 'female' ? 'women' : 'men'}/${(member.id || 0) % 100}.jpg`} 
                              alt="Member avatar" 
                              className={styles.memberAvatar}
                            />
                            {Boolean(member.is_online) && <span className={styles.onlineDot}></span>}
                          </div>
                          <div className={styles.memberInfo}>
                            <div className={styles.nameRow}>
                              <span className={styles.memberName}>{member.name || member.phone_number} {isMe ? '(You)' : ''}</span>
                              {isAdmin && (
                                <span className={styles.adminBadge}>
                                  <Shield size={12} /> Admin
                                </span>
                              )}
                            </div>
                            <span className={styles.memberPhone}>{member.description || member.phone_number}</span>
                          </div>
                          {amIAdmin && !isMe && (
                            <button 
                              onClick={() => handleRemoveMember(member.id)}
                              style={{ background: 'transparent', border: 'none', color: '#ff5252', cursor: 'pointer', padding: '6px', borderRadius: '4px', display: 'flex', alignItems: 'center' }}
                              title="Remove Participant"
                            >
                              <X size={16} />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default GroupMembersDrawer;
