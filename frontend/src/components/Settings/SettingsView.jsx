import React, { useState, useContext, useRef } from 'react';
import axios from 'axios';
import { Camera, X } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import styles from './SettingsView.module.css';

const SettingsView = ({ onClose }) => {
  const { currentUser, login, token } = useContext(AuthContext);
  
  const [name, setName] = useState(currentUser?.name || '');
  const [description, setDescription] = useState(currentUser?.description || '');
  const [profilePicture, setProfilePicture] = useState(currentUser?.profile_picture || '');
  const [gender, setGender] = useState(currentUser?.gender || 'male');
  const [chatColor, setChatColor] = useState(currentUser?.chat_color || '#00C853');
  const [incognitoSync, setIncognitoSync] = useState(() => {
    const saved = localStorage.getItem('pref_incognitoSync');
    return saved !== null ? JSON.parse(saved) : true;
  });
  const [readReceipts, setReadReceipts] = useState(() => {
    const saved = localStorage.getItem('pref_readReceipts');
    return saved !== null ? JSON.parse(saved) : true;
  });
  const [showLastSeen, setShowLastSeen] = useState(() => {
    const saved = localStorage.getItem('pref_showLastSeen');
    return saved !== null ? JSON.parse(saved) : true;
  });

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  
  const fileInputRef = useRef(null);

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        return setError('Image must be less than 2MB');
      }
      
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfilePicture(reader.result);
        setError('');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setError('');

    try {
      await axios.put('http://localhost:3000/api/users/settings', {
        name,
        description,
        gender,
        profilePicture,
        chatColor
      });
      
      // Save preferences to local storage
      localStorage.setItem('pref_incognitoSync', JSON.stringify(incognitoSync));
      localStorage.setItem('pref_readReceipts', JSON.stringify(readReceipts));
      localStorage.setItem('pref_showLastSeen', JSON.stringify(showLastSeen));

      // Update local storage and context
      const updatedUser = { ...currentUser, name, description, gender, profile_picture: profilePicture, chat_color: chatColor };
      login(token, updatedUser);
      onClose();
    } catch {
      setError('Failed to update settings');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={styles.settingsContainer}>
      <div className={styles.header}>
        <button onClick={onClose} className={styles.closeButton}>
          <X size={24} />
        </button>
        <h2>Profile & Messaging Settings</h2>
      </div>

      <div className={styles.content}>
        {error && <div className={styles.errorBanner}>{error}</div>}

        <div className={styles.profileSection}>
          <div className={styles.avatarWrapper} onClick={() => fileInputRef.current?.click()}>
            <img 
              src={profilePicture || `https://randomuser.me/api/portraits/${currentUser?.gender === 'female' ? 'women' : 'men'}/${(currentUser?.id || 0) % 100}.jpg`} 
              alt="Profile" 
              className={styles.avatar}
            />
            <div className={styles.avatarOverlay}>
              <Camera size={24} />
              <span>Change</span>
            </div>
          </div>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleImageUpload} 
            accept="image/*"
            style={{ display: 'none' }} 
          />
        </div>

        <form onSubmit={handleSave} className={styles.form}>
          <div className={styles.inputGroup}>
            <label>Your Name</label>
            <input 
              type="text" 
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your name"
              required
            />
          </div>

          <div className={styles.inputGroup}>
            <label>About</label>
            <input 
              type="text" 
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Hey there! I am using Chat."
            />
          </div>

          <div className={styles.inputGroup}>
            <label>Gender</label>
            <select 
              value={gender} 
              onChange={(e) => setGender(e.target.value)}
              style={{ width: '100%', padding: '12px', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.2)', color: 'var(--text-primary)', outline: 'none' }}
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>

          <div className={styles.inputGroup}>
            <label>Chat Out Box Color</label>
            <input 
              type="color" 
              value={chatColor}
              onChange={(e) => setChatColor(e.target.value)}
              style={{ width: '100%', height: '40px', padding: '0', cursor: 'pointer', border: 'none', borderRadius: '4px', background: 'transparent' }}
            >
            </input>
          </div>

          <h3 style={{ fontSize: '15px', color: 'var(--accent-color)', margin: '8px 0 0 0', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>Privacy & Sync Preferences</h3>

          <div className={styles.toggleGroup}>
            <div className={styles.toggleInfo}>
              <span>Multi-Tab / Incognito Live Sync</span>
              <small>Synchronize messages and deletions across multiple open tabs or incognito windows instantly</small>
            </div>
            <input 
              type="checkbox" 
              className={styles.toggleInput}
              checked={incognitoSync}
              onChange={(e) => setIncognitoSync(e.target.checked)}
            />
          </div>

          <div className={styles.toggleGroup}>
            <div className={styles.toggleInfo}>
              <span>Read Receipts (Blue Ticks)</span>
              <small>Allow contacts to see when you read their messages</small>
            </div>
            <input 
              type="checkbox" 
              className={styles.toggleInput}
              checked={readReceipts}
              onChange={(e) => setReadReceipts(e.target.checked)}
            />
          </div>

          <div className={styles.toggleGroup}>
            <div className={styles.toggleInfo}>
              <span>Show Last Seen Status</span>
              <small>Broadcast your online status and last seen timestamp</small>
            </div>
            <input 
              type="checkbox" 
              className={styles.toggleInput}
              checked={showLastSeen}
              onChange={(e) => setShowLastSeen(e.target.checked)}
            />
          </div>

          <button type="submit" className={styles.saveButton} disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default SettingsView;
