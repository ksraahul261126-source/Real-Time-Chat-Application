const db = require('./db-client');
db.all("SELECT * FROM messages ORDER BY id DESC LIMIT 5;", [], (err, rows) => {
  if (err) throw err;
  console.log(rows);
});
