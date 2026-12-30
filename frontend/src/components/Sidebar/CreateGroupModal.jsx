import React, { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowLeft, Users, Check, Search } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { NotificationContext } from '../../context/NotificationContext';
import styles from './CreateGroupModal.module.css';

const CreateGroupModal = ({ isOpen, onClose, onGroupCreated }) => {
  const [step, setStep] = useState(1);
  const [contacts, setContacts] = useState([]);
  const [selectedContactIds, setSelectedContactIds] = useState([]);
  const [groupName, setGroupName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { token, currentUser } = useContext(AuthContext);
  const { showNotification } = useContext(NotificationContext);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setSelectedContactIds([]);
      setGroupName('');
      setSearchQuery('');
      fetchContacts();
    }
  }, [isOpen]);

  const fetchContacts = async () => {
    try {
      // Fetch all users to pick from when creating a group
      const res = await axios.get('http://localhost:3000/api/users/search?q=', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setContacts(res.data || []);
    } catch (err) {
      console.error('Failed to fetch contacts for group creation', err);
    }
  };

  if (!isOpen) return null;

  const toggleSelect = (id) => {
    setSelectedContactIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const filteredContacts = contacts.filter((c) =>
    (c.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (c.phone_number || '').includes(searchQuery)
  );

  const handleNextStep = () => {
    if (selectedContactIds.length > 0) setStep(2);
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!groupName.trim() || selectedContactIds.length === 0) return;

    setIsLoading(true);
    try {
      const response = await axios.post(
        'http://localhost:3000/api/groups',
        {
          name: groupName.trim(),
          participantIds: selectedContactIds
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (response.data.success) {
        onGroupCreated(response.data.group);
        onClose();
        showNotification({ title: 'Group Created', message: `Group "${groupName.trim()}" created successfully!`, type: 'success' });
      }
    } catch (err) {
      console.error('Error creating group:', err);
      showNotification({ title: 'Error', message: err.response?.data?.error || 'Failed to create group', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={styles.modalOverlay}>
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 15 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className={styles.modalCard}
      >
        {/* Header */}
        <div className={styles.header}>
          {step === 2 && (
            <button className={styles.backBtn} onClick={() => setStep(1)} aria-label="Back to contact selection">
              <ArrowLeft size={20} />
            </button>
          )}
          <h3>{step === 1 ? 'Add group participants' : 'New group'}</h3>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        {/* STEP 1: Select Contacts */}
        {step === 1 && (
          <div className={styles.stepContainer}>
            {/* Selected Pills */}
            <AnimatePresence>
              {selectedContactIds.length > 0 && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className={styles.selectedPills}
                >
                  {selectedContactIds.map((id) => {
                    const contact = contacts.find((c) => c.id === id);
                    return (
                      <span key={id} className={styles.pill}>
                        {contact?.name || contact?.phone_number}
                        <button onClick={() => toggleSelect(id)} aria-label="Remove contact">
                          <X size={14} />
                        </button>
                      </span>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Search Box */}
            <div className={styles.searchWrapper}>
              <Search size={16} className={styles.searchIcon} />
              <input
                type="text"
                placeholder="Type contact name or phone number..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={styles.searchInput}
                autoFocus
              />
            </div>

            {/* Contacts List */}
            <div className={styles.contactList}>
              {filteredContacts.length === 0 ? (
                <div className={styles.noContacts}>No contacts found matching "{searchQuery}"</div>
              ) : (
                filteredContacts.map((contact) => {
                  const isSelected = selectedContactIds.includes(contact.id);
                  return (
                    <label
                      key={contact.id}
                      className={`${styles.contactRow} ${isSelected ? styles.selectedRow : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(contact.id)}
                      />
                      <div className={styles.avatarWrapper}>
                        <img
                          src={contact.profile_picture || `https://randomuser.me/api/portraits/${contact.gender === 'female' ? 'women' : 'men'}/${(contact.id || 0) % 100}.jpg`}
                          alt="Avatar"
                          className={styles.avatar}
                        />
                        {isSelected && (
                          <div className={styles.checkBadge}>
                            <Check size={12} />
                          </div>
                        )}
                      </div>
                      <div className={styles.contactInfo}>
                        <span className={styles.contactName}>{contact.name || contact.phone_number}</span>
                        <span className={styles.contactPhone}>{contact.phone_number}</span>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            {/* Footer / Next Button */}
            <div className={styles.footer}>
              <button
                className={styles.nextBtn}
                disabled={selectedContactIds.length === 0}
                onClick={handleNextStep}
              >
                Next ({selectedContactIds.length}) →
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Group Name */}
        {step === 2 && (
          <form onSubmit={handleCreateGroup} className={styles.stepContainer}>
            <div className={styles.groupInputWrapper}>
              <div className={styles.groupIconPlaceholder}>
                <Users size={28} />
              </div>
              <input
                type="text"
                placeholder="Group subject"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className={styles.groupNameInput}
                autoFocus
                maxLength={50}
              />
            </div>

            <div className={styles.summaryBox}>
              <p>Participants: {selectedContactIds.length} contacts selected</p>
              <div className={styles.summaryList}>
                {selectedContactIds.map((id) => {
                  const contact = contacts.find((c) => c.id === id);
                  return (
                    <span key={id} className={styles.summaryBadge}>
                      {contact?.name || contact?.phone_number}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className={styles.footer}>
              <button
                type="submit"
                className={styles.createBtn}
                disabled={!groupName.trim() || isLoading}
              >
                {isLoading ? 'Creating group...' : '✓ Create Group'}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
};

export default CreateGroupModal;
