const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('./db-client');
const { OAuth2Client } = require('google-auth-library');
const client = new OAuth2Client('787139444510-h1rrubg0k1f379gefng0ua4p69g9u2vo.apps.googleusercontent.com');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*", // Allow all origins to avoid localhost vs 127.0.0.1 issues
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Multer setup
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, 'uploads/'));
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });

// Ensure voice-notes directory exists
const voiceNotesDir = path.join(__dirname, 'uploads', 'voice-notes');
if (!fs.existsSync(voiceNotesDir)) {
  fs.mkdirSync(voiceNotesDir, { recursive: true });
}

// Multer storage specifically for audio notes
const audioStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, voiceNotesDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname) || '.webm';
    cb(null, `voice-${uniqueSuffix}${ext}`);
  }
});
const uploadAudio = multer({ storage: audioStorage, limits: { fileSize: 15 * 1024 * 1024 } });

const JWT_SECRET = "supersecret_chat_key_123"; // In production, use environment variables

// --- AUTHENTICATION ROUTES ---

// 1. Check if phone exists
app.post('/api/auth/check', (req, res) => {
  const { phoneNumber } = req.body;
  db.get('SELECT id FROM users WHERE phone_number = ?', [phoneNumber], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (row) {
      res.json({ exists: true });
    } else {
      res.json({ exists: false });
    }
  });
});

// 2. Register
app.post('/api/auth/register', async (req, res) => {
  const { phoneNumber, password, name, description, gender } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    db.run(
      'INSERT INTO users (phone_number, password_hash, name, description, gender) VALUES (?, ?, ?, ?, ?)',
      [phoneNumber, hashedPassword, name, description, gender],
      function (err) {
        if (err) {
          if (err.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ error: 'Phone number already exists' });
          }
          return res.status(500).json({ error: err.message });
        }
        
        const token = jwt.sign({ userId: this.lastID, phoneNumber }, JWT_SECRET);
        res.json({ token, user: { id: this.lastID, phoneNumber, name, description, gender, profile_picture: null, chat_color: '#00C853' } });
      }
    );
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// 3. Login
app.post('/api/auth/login', (req, res) => {
  const { phoneNumber, password } = req.body;
  
  db.get('SELECT * FROM users WHERE phone_number = ?', [phoneNumber], async (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(400).json({ error: 'User not found' });
    
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) return res.status(400).json({ error: 'Invalid password' });
    
    const token = jwt.sign({ userId: user.id, phoneNumber }, JWT_SECRET);
    res.json({ 
      token, 
      user: { id: user.id, phoneNumber: user.phone_number, name: user.name, description: user.description, gender: user.gender, profile_picture: user.profile_picture, chat_color: user.chat_color || '#00C853' } 
    });
  });
});

// 4. Google Login/Register
async function verifyGoogleToken(token) {
  try {
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: '787139444510-h1rrubg0k1f379gefng0ua4p69g9u2vo.apps.googleusercontent.com',
    });
    const payload = ticket.getPayload();
    
    // The payload contains the user's verified data
    const userid = payload['sub'];
    const email = payload['email'];
    const name = payload['name'];
    
    console.log(`User ${name} verified successfully.`);
    return payload;
  } catch (error) {
    console.error("Token verification failed", error);
    throw error;
  }
}

app.post('/api/auth/google', async (req, res) => {
  const credential = req.body.credential || req.body.token;
  if (!credential) return res.status(400).json({ error: 'Google credential required' });
  try {
    const payload = await verifyGoogleToken(credential);
    
    const { sub: google_id, email, name, picture } = payload;
    
    db.get('SELECT * FROM users WHERE google_id = ? OR email = ? OR phone_number = ?', [google_id, email, email], async (err, user) => {
      if (err) return res.status(500).json({ error: err.message });
      if (user) {
        if (!user.google_id || !user.profile_picture) {
          db.run('UPDATE users SET google_id = COALESCE(google_id, ?), email = COALESCE(email, ?), profile_picture = COALESCE(profile_picture, ?) WHERE id = ?', [google_id, email, picture, user.id]);
        }
        const token = jwt.sign({ userId: user.id, phoneNumber: user.phone_number || email }, JWT_SECRET);
        return res.json({
          token,
          user: {
            id: user.id,
            phoneNumber: user.phone_number || email,
            name: user.name || name,
            description: user.description || 'Using Chat',
            gender: user.gender || 'male',
            profile_picture: user.profile_picture || picture,
            chat_color: user.chat_color || '#00C853'
          }
        });
      } else {
        return res.json({
          isNewUser: true,
          credential,
          googleProfile: {
            google_id,
            email,
            name: name || '',
            picture: picture || null
          }
        });
      }
    });
  } catch (err) {
    res.status(400).json({ error: 'Invalid Google credential' });
  }
});

// 5. Google Complete Registration (First time onboarding)
app.post('/api/auth/google/register', async (req, res) => {
  const { credential, name, description, gender, phoneNumber } = req.body;
  if (!credential) return res.status(400).json({ error: 'Google credential required' });
  try {
    const payload = await verifyGoogleToken(credential);
    const { sub: google_id, email, picture } = payload;
    
    db.get('SELECT * FROM users WHERE google_id = ? OR email = ? OR phone_number = ?', [google_id, email, phoneNumber || email], async (err, user) => {
      if (err) return res.status(500).json({ error: err.message });
      if (user) {
        // If user somehow exists already, update personal details and return session
        db.run('UPDATE users SET name = ?, description = ?, gender = ?, google_id = COALESCE(google_id, ?), email = COALESCE(email, ?), profile_picture = COALESCE(profile_picture, ?) WHERE id = ?', [name || user.name, description || user.description, gender || user.gender, google_id, email, picture, user.id]);
        const token = jwt.sign({ userId: user.id, phoneNumber: user.phone_number || email }, JWT_SECRET);
        return res.json({
          token,
          user: {
            id: user.id,
            phoneNumber: user.phone_number || email,
            name: name || user.name,
            description: description || user.description,
            gender: gender || user.gender,
            profile_picture: user.profile_picture || picture,
            chat_color: user.chat_color || '#00C853'
          }
        });
      }

      const finalPhone = phoneNumber || email;
      const dummyPassword = await bcrypt.hash('GOOGLE_AUTH_' + Date.now() + Math.random(), 10);
      db.run(
        'INSERT INTO users (phone_number, password_hash, name, description, gender, profile_picture, google_id, email) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [finalPhone, dummyPassword, name || payload.name || 'Google User', description || 'Hey there! I am using Chat.', gender || 'male', picture, google_id, email],
        function (err) {
          if (err) {
            if (err.message.includes('UNIQUE constraint failed')) {
              return res.status(400).json({ error: 'Account or phone number already exists' });
            }
            return res.status(500).json({ error: err.message });
          }
          const token = jwt.sign({ userId: this.lastID, phoneNumber: finalPhone }, JWT_SECRET);
          res.json({
            token,
            user: {
              id: this.lastID,
              phoneNumber: finalPhone,
              name: name || payload.name || 'Google User',
              description: description || 'Hey there! I am using Chat.',
              gender: gender || 'male',
              profile_picture: picture,
              chat_color: '#00C853'
            }
          });
        }
      );
    });
  } catch (err) {
    res.status(400).json({ error: 'Invalid Google credential during registration' });
  }
});

// Middleware to verify JWT for protected routes
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) return res.sendStatus(401);
  
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user; // { userId, phoneNumber }
    next();
  });
};

// --- API ROUTES ---

// Update User Settings (DP, Name, Description, Chat Color)
app.put('/api/users/settings', authenticateToken, (req, res) => {
  const { name, description, gender, profilePicture, chatColor } = req.body;
  db.run(
    'UPDATE users SET name = ?, description = ?, gender = ?, profile_picture = ?, chat_color = ? WHERE id = ?',
    [name, description, gender, profilePicture, chatColor, req.user.userId],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, user: { name, description, gender, profile_picture: profilePicture, chat_color: chatColor } });
    }
  );
});

// Upload media attachment
app.post('/api/messages/upload', authenticateToken, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const fileUrl = `http://localhost:3000/uploads/${req.file.filename}`;
  res.json({ url: fileUrl });
});

// Upload audio / voice note
app.post('/api/messages/upload-audio', authenticateToken, uploadAudio.single('audioFile'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No audio file uploaded' });
  const fileUrl = `http://localhost:3000/uploads/voice-notes/${req.file.filename}`;
  res.json({ success: true, url: fileUrl });
});

// --- GROUP CHATS API ---

// Get all groups where current user is a participant
app.get('/api/groups', authenticateToken, (req, res) => {
  const query = `
    SELECT c.id as group_id, c.name, c.avatar_url, c.created_by, c.created_at,
           (SELECT COUNT(*) FROM conversation_participants cp2 WHERE cp2.conversation_id = c.id) as participant_count
    FROM conversations c
    JOIN conversation_participants cp ON c.id = cp.conversation_id
    WHERE cp.user_id = ?
    ORDER BY c.id DESC
  `;
  db.all(query, [req.user.userId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    
    if (!rows || rows.length === 0) return res.json([]);

    let completed = 0;
    const groups = [];

    rows.forEach((g) => {
      db.all(
        'SELECT u.id, u.phone_number, u.name, u.description, u.profile_picture, u.gender, u.is_online, cp.role FROM users u JOIN conversation_participants cp ON u.id = cp.user_id WHERE cp.conversation_id = ?',
        [g.group_id],
        (err, participants) => {
          groups.push({
            id: `group_${g.group_id}`,
            group_id: g.group_id,
            is_group: true,
            name: g.name,
            created_by: g.created_by,
            created_at: g.created_at,
            phone_number: `${g.participant_count} members`,
            description: `Group chat • ${g.participant_count} members`,
            profile_picture: g.avatar_url || null,
            participants: participants || []
          });
          completed++;
          if (completed === rows.length) {
            // Sort by group_id descending to maintain order
            groups.sort((a, b) => b.group_id - a.group_id);
            res.json(groups);
          }
        }
      );
    });
  });
});

// Get participants of a specific group
app.get('/api/groups/:groupId/participants', authenticateToken, (req, res) => {
  const groupId = parseInt(req.params.groupId.toString().replace('group_', ''));
  db.all(
    'SELECT u.id, u.phone_number, u.name, u.description, u.profile_picture, u.gender, u.is_online, cp.role FROM users u JOIN conversation_participants cp ON u.id = cp.user_id WHERE cp.conversation_id = ?',
    [groupId],
    (err, participants) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(participants || []);
    }
  );
});

// Add participant to an existing group
app.post('/api/groups/:groupId/participants', authenticateToken, (req, res) => {
  const groupId = parseInt(req.params.groupId.toString().replace('group_', ''));
  const { participantIds } = req.body;
  if (!Array.isArray(participantIds) || participantIds.length === 0) {
    return res.status(400).json({ error: 'No participants provided' });
  }

  let completed = 0;
  participantIds.forEach((uid) => {
    db.run(
      'INSERT OR IGNORE INTO conversation_participants (conversation_id, user_id, role) VALUES (?, ?, ?)',
      [groupId, Number(uid), 'member'],
      () => {
        completed++;
        if (completed === participantIds.length) {
          db.all(
            'SELECT u.id, u.phone_number, u.name, u.description, u.profile_picture, u.gender, u.is_online, cp.role FROM users u JOIN conversation_participants cp ON u.id = cp.user_id WHERE cp.conversation_id = ?',
            [groupId],
            (err, participants) => {
              if (err) return res.status(500).json({ error: err.message });
              // Notify group members
              db.get('SELECT * FROM conversations WHERE id = ?', [groupId], (err, groupData) => {
                const updatedGroup = {
                  id: `group_${groupId}`,
                  group_id: groupId,
                  is_group: true,
                  name: groupData?.name || 'Group',
                  phone_number: `${participants.length} members`,
                  description: `Group chat • ${participants.length} members`,
                  profile_picture: groupData?.avatar_url || null,
                  participants: participants || []
                };
                io.to(`group:${groupId}`).emit('group_updated', updatedGroup);
                // Also join new participants to room and emit notification directly
                participantIds.forEach((newUid) => {
                  if (connectedUsers[newUid]) {
                    connectedUsers[newUid].forEach((sId) => {
                      const s = io.sockets.sockets.get(sId);
                      if (s) s.join(`group:${groupId}`);
                    });
                  }
                  io.to(`user:${newUid}`).emit('new_group_created', updatedGroup);
                });
                res.json({ success: true, participants });
              });
            }
          );
        }
      }
    );
  });
});

// Remove participant from group or leave group
app.delete('/api/groups/:groupId/participants/:targetUserId', authenticateToken, (req, res) => {
  const groupId = parseInt(req.params.groupId.toString().replace('group_', ''));
  const targetUserId = parseInt(req.params.targetUserId);
  const currentUserId = req.user.userId;

  // Check if current user is admin OR if they are removing themselves (leaving)
  db.get('SELECT role FROM conversation_participants WHERE conversation_id = ? AND user_id = ?', [groupId, currentUserId], (err, row) => {
    if (err || !row) return res.status(403).json({ error: 'Not authorized or not in group' });
    if (row.role !== 'admin' && Number(currentUserId) !== Number(targetUserId)) {
      return res.status(403).json({ error: 'Only admins can remove other participants' });
    }

    db.run('DELETE FROM conversation_participants WHERE conversation_id = ? AND user_id = ?', [groupId, targetUserId], function(err) {
      if (err) return res.status(500).json({ error: err.message });

      db.all(
        'SELECT u.id, u.phone_number, u.name, u.description, u.profile_picture, u.gender, u.is_online, cp.role FROM users u JOIN conversation_participants cp ON u.id = cp.user_id WHERE cp.conversation_id = ?',
        [groupId],
        (err, participants) => {
          if (err) return res.status(500).json({ error: err.message });
          db.get('SELECT * FROM conversations WHERE id = ?', [groupId], (err, groupData) => {
            const updatedGroup = {
              id: `group_${groupId}`,
              group_id: groupId,
              is_group: true,
              name: groupData?.name || 'Group',
              phone_number: `${(participants || []).length} members`,
              description: `Group chat • ${(participants || []).length} members`,
              profile_picture: groupData?.avatar_url || null,
              participants: participants || []
            };

            io.to(`group:${groupId}`).emit('group_updated', updatedGroup);
            io.to(`user:${targetUserId}`).emit('group_left', { groupId: `group_${groupId}`, numericGroupId: groupId });

            if (connectedUsers[targetUserId]) {
              connectedUsers[targetUserId].forEach(sId => {
                const s = io.sockets.sockets.get(sId);
                if (s) s.leave(`group:${groupId}`);
              });
            }

            res.json({ success: true, participants: participants || [] });
          });
        }
      );
    });
  });
});

// Create a Group Chat
app.post('/api/groups', authenticateToken, async (req, res) => {
  try {
    const { name, participantIds } = req.body;
    const creatorId = req.user.userId;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Group name is required' });
    }
    if (!Array.isArray(participantIds) || participantIds.length < 1) {
      return res.status(400).json({ error: 'Select at least 1 contact to create a group' });
    }

    const allUserIds = [...new Set([creatorId, ...participantIds.map(Number)])];

    db.run(
      'INSERT INTO conversations (is_group, name, created_by) VALUES (1, ?, ?)',
      [name.trim(), creatorId],
      function (err) {
        if (err) return res.status(500).json({ error: err.message });
        const conversationId = this.lastID;

        let completed = 0;
        let hasError = false;

        allUserIds.forEach((uid) => {
          const role = uid === creatorId ? 'admin' : 'member';
          db.run(
            'INSERT INTO conversation_participants (conversation_id, user_id, role) VALUES (?, ?, ?)',
            [conversationId, uid, role],
            (err) => {
              if (err && !hasError) {
                hasError = true;
                return res.status(500).json({ error: err.message });
              }
              completed++;
              if (completed === allUserIds.length && !hasError) {
                db.all(
                  'SELECT u.id, u.phone_number, u.name, u.description, u.profile_picture, cp.role FROM users u JOIN conversation_participants cp ON u.id = cp.user_id WHERE cp.conversation_id = ?',
                  [conversationId],
                  (err, participants) => {
                    if (err) return res.status(500).json({ error: err.message });

                    const newGroup = {
                      id: `group_${conversationId}`,
                      group_id: conversationId,
                      is_group: true,
                      name: name.trim(),
                      created_by: creatorId,
                      created_at: new Date().toISOString(),
                      profile_picture: null,
                      phone_number: `${participants.length} members`,
                      description: `Group chat • ${participants.length} members`,
                      participants: participants || []
                    };

                    // Real-time notification to all selected participants
                    allUserIds.forEach((uid) => {
                      if (connectedUsers[uid]) {
                        connectedUsers[uid].forEach((sId) => {
                          const s = io.sockets.sockets.get(sId);
                          if (s) s.join(`group:${conversationId}`);
                        });
                      }
                      io.to(`user:${uid}`).emit('new_group_created', newGroup);
                    });

                    res.status(201).json({ success: true, group: newGroup });
                  }
                );
              }
            }
          );
        });
      }
    );
  } catch (err) {
    console.error('Group Creation Error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get active users (users current user has chatted with)
app.get('/api/users/active', authenticateToken, (req, res) => {
  const query = `
    SELECT DISTINCT u.id, u.phone_number, u.name, u.description, u.gender, u.profile_picture 
    FROM users u
    JOIN messages m ON (u.id = m.sender_id OR u.id = m.receiver_id)
    WHERE u.id != ? AND (m.sender_id = ? OR m.receiver_id = ?)
  `;
  db.all(query, [req.user.userId, req.user.userId, req.user.userId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Search all users
app.get('/api/users/search', authenticateToken, (req, res) => {
  const q = req.query.q || '';
  const searchStr = `%${q}%`;
  db.all(
    'SELECT id, phone_number, name, description, gender, profile_picture FROM users WHERE id != ? AND (phone_number LIKE ? OR name LIKE ?)', 
    [req.user.userId, searchStr, searchStr], 
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    }
  );
});

// Get messages between current user and another user (or group) with cursor-based pagination
app.get('/api/messages/:otherUserId', authenticateToken, (req, res) => {
  const currentUserId = req.user.userId;
  const otherUserId = req.params.otherUserId;
  const limit = parseInt(req.query.limit) || 50;
  const beforeId = req.query.beforeId ? parseInt(req.query.beforeId) : null;
  
  if (otherUserId.toString().startsWith('group_') || req.query.is_group === 'true') {
    const groupId = parseInt(otherUserId.toString().replace('group_', ''));
    let query = `
      SELECT m.*, u.name as sender_name, u.phone_number as sender_phone, u.profile_picture as sender_avatar, u.gender as sender_gender
      FROM messages m
      LEFT JOIN users u ON m.sender_id = u.id
      WHERE m.group_id = ?
    `;
    const params = [groupId];
    if (beforeId) {
      query += ` AND m.id < ?`;
      params.push(beforeId);
    }
    query += ` ORDER BY m.id DESC LIMIT ?`;
    params.push(limit);
    db.all(query, params, (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json((rows || []).reverse());
    });
    return;
  }

  let query = `SELECT * FROM messages 
               WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))`;
  const params = [currentUserId, otherUserId, otherUserId, currentUserId];
  
  if (beforeId) {
    query += ` AND id < ?`;
    params.push(beforeId);
  }
  
  query += ` ORDER BY id DESC LIMIT ?`;
  params.push(limit);

  db.all(query, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows.reverse());
  });
});

// Delete all messages between current user and another user
app.delete('/api/messages/:otherUserId', authenticateToken, (req, res) => {
  const currentUserId = req.user.userId;
  const otherUserId = req.params.otherUserId;
  
  db.run(
    `DELETE FROM messages 
     WHERE (sender_id = ? AND receiver_id = ?) 
        OR (sender_id = ? AND receiver_id = ?)`,
    [currentUserId, otherUserId, otherUserId, currentUserId],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, deletedCount: this.changes });
    }
  );
});

// 1. WhatsApp-Style "Delete for Everyone" REST Controller (Soft-Delete with 60-min check)
app.delete('/api/messages/item/:messageId', authenticateToken, (req, res) => {
  const currentUserId = req.user.userId;
  const messageId = req.params.messageId;

  db.get('SELECT * FROM messages WHERE id = ?', [messageId], (err, msg) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!msg) return res.status(404).json({ error: 'Message not found' });

    if (msg.sender_id !== currentUserId) {
      return res.status(403).json({ error: 'Unauthorized to delete this message' });
    }

    const msgTimestampStr = msg.timestamp.endsWith('Z') ? msg.timestamp : msg.timestamp.replace(' ', 'T') + 'Z';
    const diffMinutes = (Date.now() - new Date(msgTimestampStr).getTime()) / (1000 * 60);
    if (diffMinutes > 60) {
      return res.status(400).json({ error: 'Messages can only be deleted within 60 minutes of sending' });
    }

    db.run(
      "DELETE FROM messages WHERE id = ?",
      [messageId],
      function (err) {
        if (err) return res.status(500).json({ error: err.message });
        
        const payload = { messageId: parseInt(messageId) };
        io.to(`user:${msg.sender_id}`).emit('message_deleted', payload);
        io.to(`user:${msg.receiver_id}`).emit('message_deleted', payload);

        res.json({ success: true });
      }
    );
  });
});

// 2. Scheduled Messages REST Controller
app.post('/api/messages/schedule', authenticateToken, (req, res) => {
  const senderId = req.user.userId;
  const { receiverId, text, attachmentUrl, attachmentType, scheduledAt } = req.body;

  if (!receiverId || !text || !scheduledAt) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  db.run(
    'INSERT INTO scheduled_messages (sender_id, receiver_id, text, attachment_url, attachment_type, scheduled_at) VALUES (?, ?, ?, ?, ?, ?)',
    [senderId, receiverId, text, attachmentUrl || null, attachmentType || null, new Date(scheduledAt).toISOString()],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, scheduledId: this.lastID });
    }
  );
});

// --- SOCKET.IO ---

// Keep track of connected users: { userId: Set<socketId> }
const connectedUsers = {};

io.on('connection', (socket) => {
  console.log('A user connected:', socket.id);
  
  socket.on('join_conversation_room', (conversationId) => {
    if (!conversationId) return;
    const gId = conversationId.toString().replace('group_', '');
    socket.join(`group:${gId}`);
  });

  // User logs in and registers their socket
  socket.on('register_user', (userId) => {
    if (!userId) return;
    if (!connectedUsers[userId]) {
      connectedUsers[userId] = new Set();
    }
    connectedUsers[userId].add(socket.id);
    socket.join(`user:${userId}`);
    console.log(`User ${userId} registered with socket ${socket.id} and joined room user:${userId}`);
    
    // Auto-join any group rooms this user belongs to
    db.all('SELECT conversation_id FROM conversation_participants WHERE user_id = ?', [userId], (err, rows) => {
      if (!err && rows) {
        rows.forEach(r => {
          socket.join(`group:${r.conversation_id}`);
        });
      }
    });
    
    // Phase 1 Foundation: Mark user online in DB
    db.run('UPDATE users SET is_online = 1 WHERE id = ?', [userId], () => {});

    // Broadcast to everyone that this user is online
    io.emit('user_online', userId);
    
    // Send the current list of online users to the newly connected user
    socket.emit('online_users_list', Object.keys(connectedUsers));

    // Phase 1 Foundation: Auto-catchup delivery status!
    // Upgrade all 'sent' messages addressed to this newly reconnected user to 'delivered'
    db.all("SELECT id, sender_id FROM messages WHERE receiver_id = ? AND status = 'sent'", [userId], (err, rows) => {
      if (!err && rows && rows.length > 0) {
        db.run("UPDATE messages SET status = 'delivered' WHERE receiver_id = ? AND status = 'sent'", [userId], () => {
          // Group by senderId to emit batch delivery notifications
          const bySender = {};
          rows.forEach(row => {
            if (!bySender[row.sender_id]) bySender[row.sender_id] = [];
            bySender[row.sender_id].push(row.id);
          });
          for (let [senderId, msgIds] of Object.entries(bySender)) {
            io.to(`user:${senderId}`).emit('message_delivered', { messageIds: msgIds, receiverId: userId });
          }
        });
      }
    });
  });

  // Phase 1 Foundation: Typing Indicators
  socket.on('typing_start', ({ senderId, receiverId }) => {
    if (receiverId && receiverId.toString().startsWith('group_')) {
      const gId = receiverId.toString().replace('group_', '');
      socket.to(`group:${gId}`).emit('typing_start', { senderId, groupId: receiverId });
    } else {
      io.to(`user:${receiverId}`).emit('typing_start', { senderId });
    }
  });

  socket.on('typing_stop', ({ senderId, receiverId }) => {
    if (receiverId && receiverId.toString().startsWith('group_')) {
      const gId = receiverId.toString().replace('group_', '');
      socket.to(`group:${gId}`).emit('typing_stop', { senderId, groupId: receiverId });
    } else {
      io.to(`user:${receiverId}`).emit('typing_stop', { senderId });
    }
  });

  // Handle sending a message
  socket.on('send_message', (data) => {
    console.log('Received send_message event:', data);
    const { senderId, receiverId, text, attachmentUrl, attachmentType, is_group, group_id } = data;
    
    const isGroupMsg = is_group || (receiverId && receiverId.toString().startsWith('group_')) || group_id;
    if (isGroupMsg) {
      const gId = group_id || parseInt(receiverId.toString().replace('group_', ''));
      db.run(
        'INSERT INTO messages (sender_id, receiver_id, group_id, text, status, attachment_url, attachment_type) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [senderId, 0, gId, text, 'delivered', attachmentUrl || null, attachmentType || null],
        function (err) {
          if (err) return console.error(err);
          const msgId = this.lastID;
          db.get('SELECT name, phone_number, profile_picture, gender FROM users WHERE id = ?', [senderId], (err, senderUser) => {
            const newMessage = {
              id: msgId,
              sender_id: senderId,
              receiver_id: `group_${gId}`,
              group_id: gId,
              is_group: true,
              text,
              status: 'delivered',
              attachment_url: attachmentUrl || null,
              attachment_type: attachmentType || null,
              timestamp: new Date().toISOString(),
              sender_name: senderUser?.name || senderUser?.phone_number || `Member ${senderId}`,
              sender_phone: senderUser?.phone_number || '',
              sender_avatar: senderUser?.profile_picture || null,
              sender_gender: senderUser?.gender || null
            };
            
            socket.emit('receive_message', newMessage);
            io.to(`group:${gId}`).emit('receive_message', newMessage);
            db.all('SELECT user_id FROM conversation_participants WHERE conversation_id = ?', [gId], (err, participants) => {
              if (!err && participants) {
                participants.forEach(p => {
                  if (Number(p.user_id) !== Number(senderId)) {
                    io.to(`user:${p.user_id}`).emit('receive_message', newMessage);
                  }
                });
              }
            });
          });
        }
      );
      return;
    }

    // Check if receiver is online to set status immediately as 'delivered' (or just sent)
    const receiverSockets = connectedUsers[receiverId];
    const isOnline = receiverSockets && receiverSockets.size > 0;
    const initialStatus = isOnline ? 'delivered' : 'sent';

    // Save to DB
    db.run(
      'INSERT INTO messages (sender_id, receiver_id, text, status, attachment_url, attachment_type) VALUES (?, ?, ?, ?, ?, ?)',
      [senderId, receiverId, text, initialStatus, attachmentUrl || null, attachmentType || null],
      function (err) {
        if (err) return console.error(err);
        
        const newMessage = {
          id: this.lastID,
          sender_id: senderId,
          receiver_id: receiverId,
          text,
          status: initialStatus,
          attachment_url: attachmentUrl || null,
          attachment_type: attachmentType || null,
          timestamp: new Date().toISOString()
        };
        
        // Always emit directly back to the sending socket so the sender UI updates immediately!
        socket.emit('receive_message', newMessage);
        // Also emit to all windows/incognito tabs of sender and receiver
        io.to(`user:${senderId}`).emit('receive_message', newMessage);
        if (Number(senderId) !== Number(receiverId)) {
          io.to(`user:${receiverId}`).emit('receive_message', newMessage);
        }
      }
    );
  });

  // Handle editing a message
  socket.on('edit_message', (data) => {
    const { messageId, text, receiverId } = data;
    db.run('UPDATE messages SET text = ?, is_edited = 1 WHERE id = ?', [text, messageId], function(err) {
      if (err) return console.error(err);
      
      const updateData = { messageId: Number(messageId), text, is_edited: true };
      db.get('SELECT sender_id FROM messages WHERE id = ?', [messageId], (err, row) => {
        const senderId = row ? row.sender_id : null;
        if (senderId) io.to(`user:${senderId}`).emit('message_edited', updateData);
        if (receiverId && Number(receiverId) !== Number(senderId)) io.to(`user:${receiverId}`).emit('message_edited', updateData);
      });
    });
  });

  // Handle deleting a message permanently from database and chat
  socket.on('delete_message', (data) => {
    const { messageId, receiverId } = data;
    db.get('SELECT sender_id, timestamp FROM messages WHERE id = ?', [messageId], (err, row) => {
      if (err || !row) {
        // Even if not found in db (e.g. already deleted), emit to client so it removes from UI
        socket.emit('message_deleted', { messageId: Number(messageId) });
        return;
      }
      db.run(
        "DELETE FROM messages WHERE id = ?",
        [messageId],
        function(err) {
          if (err) return console.error(err);
          const deleteData = { messageId: Number(messageId) };
          socket.emit('message_deleted', deleteData);
          io.to(`user:${row.sender_id}`).emit('message_deleted', deleteData);
          if (receiverId && Number(receiverId) !== Number(row.sender_id)) {
            io.to(`user:${receiverId}`).emit('message_deleted', deleteData);
          }
        }
      );
    });
  });


  // Handle marking messages as read
  socket.on('mark_messages_read', (data) => {
    const { senderId, receiverId } = data; // Current user is receiverId
    
    db.run(
      "UPDATE messages SET status = 'read' WHERE sender_id = ? AND receiver_id = ? AND status != 'read'",
      [senderId, receiverId],
      function (err) {
        if (err) return console.error(err);
        
        // Notify the sender that their messages were read
        io.to(`user:${senderId}`).emit('messages_were_read', { readerId: receiverId });
      }
    );
  });

  // Handle deleting a chat
  socket.on('chat_deleted', (data) => {
    const { senderId, receiverId } = data;
    const receiverSockets = connectedUsers[receiverId];
    if (receiverSockets) {
      receiverSockets.forEach(socketId => {
        io.to(socketId).emit('chat_was_deleted', { byUserId: senderId });
      });
    }
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    let disconnectedUserId = null;
    for (let [userId, sockets] of Object.entries(connectedUsers)) {
      if (sockets.has(socket.id)) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          disconnectedUserId = userId;
          delete connectedUsers[userId];
        }
        break;
      }
    }
    
    if (disconnectedUserId) {
      const timestamp = new Date().toISOString();
      db.run('UPDATE users SET is_online = 0, last_seen = ? WHERE id = ?', [timestamp, disconnectedUserId], () => {});
      io.emit('user_offline', { userId: disconnectedUserId, lastSeen: timestamp });
    }
  });
});

// Background Worker: Dispatch Scheduled Messages Every 30 Seconds
setInterval(() => {
  const nowIso = new Date().toISOString();
  db.all(
    "SELECT * FROM scheduled_messages WHERE status = 'pending' AND scheduled_at <= ?",
    [nowIso],
    (err, rows) => {
      if (err || !rows || rows.length === 0) return;
      rows.forEach(schedMsg => {
        const receiverSockets = connectedUsers[schedMsg.receiver_id];
        const isOnline = receiverSockets && receiverSockets.size > 0;
        const initialStatus = isOnline ? 'delivered' : 'sent';

        db.run(
          "INSERT INTO messages (sender_id, receiver_id, text, status, attachment_url, attachment_type, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [schedMsg.sender_id, schedMsg.receiver_id, schedMsg.text, initialStatus, schedMsg.attachment_url || null, schedMsg.attachment_type || null, nowIso],
          function(err) {
            if (!err) {
              const newMsgId = this.lastID;
              // Mark scheduled message dispatched
              db.run("UPDATE scheduled_messages SET status = 'sent' WHERE id = ?", [schedMsg.id]);

              const dispatchedMsg = {
                id: newMsgId,
                sender_id: schedMsg.sender_id,
                receiver_id: schedMsg.receiver_id,
                text: schedMsg.text,
                status: initialStatus,
                attachment_url: schedMsg.attachment_url || null,
                attachment_type: schedMsg.attachment_type || null,
                timestamp: nowIso
              };

              io.to(`user:${schedMsg.sender_id}`).emit('receive_message', dispatchedMsg);
              io.to(`user:${schedMsg.receiver_id}`).emit('receive_message', dispatchedMsg);
            }
          }
        );
      });
    }
  );
}, 30000);

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
