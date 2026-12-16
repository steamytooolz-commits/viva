// Delete the local SQLite database files. The next request re-creates and re-seeds them.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.env.VIVA_DB_PATH ? path.dirname(process.env.VIVA_DB_PATH) : path.join(process.cwd(), 'data');
const base = process.env.VIVA_DB_PATH || path.join(dir, 'viva.db');

for (const suffix of ['', '-wal', '-shm', '-journal']) {
  const file = base + suffix;
  if (fs.existsSync(file)) {
    fs.rmSync(file);
    console.log('removed', file);
  }
}
if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
console.log('local database reset. The next request seeds the sample board.');
