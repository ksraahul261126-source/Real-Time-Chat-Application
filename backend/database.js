const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'chat.db');

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database', err.message);
  } else {
    console.log('Connected to the SQLite database.');
    
    // Create Users Table
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone_number TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Create Messages Table
    db.run(`CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'sent',
      FOREIGN KEY (sender_id) REFERENCES users (id),
      FOREIGN KEY (receiver_id) REFERENCES users (id)
    )`, () => {
      // Safely attempt to add columns to existing tables (fails silently if they exist)
      db.run("ALTER TABLE users ADD COLUMN profile_picture TEXT", () => {});
      db.run("ALTER TABLE users ADD COLUMN chat_color TEXT DEFAULT '#00C853'", () => {});
      db.run("ALTER TABLE users ADD COLUMN gender TEXT", () => {});
      db.run("ALTER TABLE users ADD COLUMN google_id TEXT", () => {});
      db.run("ALTER TABLE users ADD COLUMN email TEXT", () => {});
      db.run("ALTER TABLE messages ADD COLUMN status TEXT DEFAULT 'sent'", () => {
        // After adding status, update old messages to 'read' so they don't break
        db.run("UPDATE messages SET status = 'read' WHERE status IS NULL", () => {});
      });
      db.run("ALTER TABLE messages ADD COLUMN attachment_url TEXT", () => {});
      db.run("ALTER TABLE messages ADD COLUMN attachment_type TEXT", () => {});
      db.run("ALTER TABLE messages ADD COLUMN is_edited BOOLEAN DEFAULT 0", () => {});
      
      // Phase 1 Foundation: Presence tracking columns
      db.run("ALTER TABLE users ADD COLUMN last_seen DATETIME DEFAULT CURRENT_TIMESTAMP", () => {});
      db.run("ALTER TABLE users ADD COLUMN is_online BOOLEAN DEFAULT 0", () => {});

      // Phase 1 Foundation: Performance & Cursor Pagination Indexes
      db.run("CREATE INDEX IF NOT EXISTS idx_messages_cursor ON messages(sender_id, receiver_id, id DESC)", () => {});
      db.run("CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(receiver_id, status)", () => {});

      // Soft-Delete support for "Delete for Everyone"
      db.run("ALTER TABLE messages ADD COLUMN is_deleted BOOLEAN DEFAULT 0", () => {});

      // Scheduled Messages table
      db.run(`CREATE TABLE IF NOT EXISTS scheduled_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender_id INTEGER NOT NULL,
        receiver_id INTEGER NOT NULL,
        text TEXT NOT NULL,
        attachment_url TEXT,
        attachment_type TEXT,
        scheduled_at DATETIME NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (sender_id) REFERENCES users (id),
        FOREIGN KEY (receiver_id) REFERENCES users (id)
      )`, () => {});

      // Conversations Table (for Group Chats and multi-user links)
      db.run(`CREATE TABLE IF NOT EXISTS conversations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        is_group BOOLEAN DEFAULT 1,
        name TEXT NOT NULL,
        avatar_url TEXT NULL,
        created_by INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (created_by) REFERENCES users (id)
      )`, () => {});

      // Conversation Participants Table (designates creator as admin)
      db.run(`CREATE TABLE IF NOT EXISTS conversation_participants (
        conversation_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        role TEXT DEFAULT 'member',
        joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (conversation_id, user_id),
        FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      )`, () => {});

      // Add group_id to messages table for group messaging support
      db.run("ALTER TABLE messages ADD COLUMN group_id INTEGER DEFAULT NULL", () => {});
    });
  }
});

module.exports = db;
