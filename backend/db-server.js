const express = require('express');
const cors = require('cors');
const db = require('./database');

const app = express();
const PORT = 4001;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Health Check
app.get('/api/db/status', (req, res) => {
  res.json({ status: 'online', database: 'connected', port: PORT });
});

// Execute SQL RUN (INSERT, UPDATE, DELETE)
app.post('/api/db/run', (req, res) => {
  const { query, params } = req.body;
  if (!query) return res.status(400).json({ error: 'SQL query is required' });

  db.run(query, params || [], function (err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({
      success: true,
      lastID: this.lastID,
      changes: this.changes
    });
  });
});

// Execute SQL GET (single row SELECT)
app.post('/api/db/get', (req, res) => {
  const { query, params } = req.body;
  if (!query) return res.status(400).json({ error: 'SQL query is required' });

  db.get(query, params || [], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({
      success: true,
      row: row || null
    });
  });
});

// Execute SQL ALL (multiple rows SELECT)
app.post('/api/db/all', (req, res) => {
  const { query, params } = req.body;
  if (!query) return res.status(400).json({ error: 'SQL query is required' });

  db.all(query, params || [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({
      success: true,
      rows: rows || []
    });
  });
});

app.listen(PORT, () => {
  console.log(`[Database Server] Microservice listening on port ${PORT}`);
});
