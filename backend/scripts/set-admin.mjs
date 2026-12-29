// Usage (inside backend): node scripts/set-admin.mjs YourPassword
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { get, run } from '../server/db.js';
import { ensureAdmin } from '../server/seed.js';

const password = process.argv[2];
if (!password || password.length < 8) {
  console.log('Parol kamida 8 belgi: node scripts/set-admin.mjs ParolingizShuYerda');
  process.exit(1);
}
const name = (process.env.ADMIN_USERNAME || 'Mirsamad').trim();
const find = () => get("SELECT id, username FROM users WHERE role = 'admin' OR username = ? ORDER BY role = 'admin' DESC LIMIT 1", name);
if (!find()) { process.env.ADMIN_PASSWORD = password; await ensureAdmin(); }
const user = find();
run("UPDATE users SET password_hash = ?, role = 'admin', is_suspended = 0 WHERE id = ?", await bcrypt.hash(password, 10), user.id);
console.log(`Tayyor. Login: ${user.username}  Parol: siz yozgan parol`);
process.exit(0);
