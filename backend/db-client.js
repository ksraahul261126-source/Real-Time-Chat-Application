const http = require('http');

const DB_SERVER_PORT = process.env.DB_SERVER_PORT || 4001;
const DB_SERVER_HOST = process.env.DB_SERVER_HOST || 'localhost';

function sendQuery(endpoint, query, params, callback) {
  if (typeof params === 'function') {
    callback = params;
    params = [];
  }

  const postData = JSON.stringify({ query, params: params || [] });

  const options = {
    hostname: DB_SERVER_HOST,
    port: DB_SERVER_PORT,
    path: `/api/db/${endpoint}`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(postData)
    }
  };

  const req = http.request(options, (res) => {
    let data = '';
    res.on('data', (chunk) => {
      data += chunk;
    });
    res.on('end', () => {
      try {
        const parsed = JSON.parse(data);
        if (res.statusCode >= 400 || parsed.error) {
          const err = new Error(parsed.error || `HTTP error ${res.statusCode}`);
          if (callback) callback.call({ lastID: 0, changes: 0 }, err);
          return;
        }
        if (callback) {
          if (endpoint === 'run') {
            const context = { lastID: parsed.lastID, changes: parsed.changes };
            callback.call(context, null);
          } else if (endpoint === 'get') {
            callback(null, parsed.row);
          } else if (endpoint === 'all') {
            callback(null, parsed.rows);
          }
        }
      } catch (err) {
        if (callback) callback.call({ lastID: 0, changes: 0 }, err);
      }
    });
  });

  req.on('error', (err) => {
    console.error(`[db-client] Error communicating with Database Server on port ${DB_SERVER_PORT}:`, err.message);
    if (callback) callback.call({ lastID: 0, changes: 0 }, err);
  });

  req.write(postData);
  req.end();
}

const db = {
  run: (query, params, callback) => sendQuery('run', query, params, callback),
  get: (query, params, callback) => sendQuery('get', query, params, callback),
  all: (query, params, callback) => sendQuery('all', query, params, callback),
};

module.exports = db;
