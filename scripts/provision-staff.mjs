// Create or reset ONE staff account with username + password typed privately in your own terminal.
//   node --env-file=.env.local scripts/provision-staff.mjs <owner|moderator> <username>
// The password is read with hidden input (never an argument, never logged, never stored in the repo).
// The Supabase Auth identity uses an internal, non-deliverable address; staff sign in by USERNAME only.
// Database rule: at most one active owner and one active moderator exist (exactly two operational accounts).
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
// Optional: --random-to <file> generates a 32-char random password (crypto.randomBytes) instead of prompting, and writes
// {username,password} JSON to <file>, which must be OUTSIDE this repository. The password is never printed or passed as an argument.
const rtIdx = argv.indexOf('--random-to');
const randomTo = rtIdx >= 0 ? path.resolve(argv[rtIdx + 1] || '') : null;
if (rtIdx >= 0) argv.splice(rtIdx, 2);
const relOut = randomTo ? path.relative(process.cwd(), randomTo) : '';
if (randomTo && relOut && !path.isAbsolute(relOut) && !relOut.startsWith('..')) { console.error('--random-to must point outside the repository'); process.exit(2); }
const [kind, usernameRaw] = argv;
const MOD_CAPS = ['catalog.read', 'orders.read', 'customer_pii.read', 'inventory.adjust'];
// Usernames are stored without spaces ("admin 123" -> "admin123"); the login form applies the same normalisation.
const username = (usernameRaw || '').toLowerCase().replace(/\s+/g, '');
if (!['owner', 'moderator'].includes(kind) || !/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
  console.error('usage: provision-staff.mjs <owner|moderator> <username (3-32 chars: a-z 0-9 . _ -)>');
  process.exit(2);
}
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) { console.error('missing Supabase env (use --env-file=.env.local)'); process.exit(2); }

function ask(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(q)) process.stdout.write(s); else if (/[\r\n]/.test(s)) process.stdout.write('\n'); };
    rl.question(q, (a) => { rl.close(); resolve(a); });
  });
}
let pw;
let pw2;
if (randomTo) { pw = randomBytes(24).toString('base64url'); pw2 = pw; } else {
  pw = await ask('Password (min 12 chars): ');
  pw2 = await ask('Repeat password: ');
}
if (pw !== pw2 || pw.length < 12) { console.error('Passwords differ or are shorter than 12 characters. Nothing changed.'); process.exit(1); }

const sb = createClient(url, key, { auth: { persistSession: false } });
const role = kind === 'owner' ? 'owner' : 'employee';
const { data: existing } = await sb.from('staff_profiles').select('user_id,username,is_active').eq('username', username).maybeSingle();
let uid = existing?.user_id;
if (uid) {
  const { error } = await sb.auth.admin.updateUserById(uid, { password: pw });
  if (error) { console.error('password update failed'); process.exit(1); }
} else {
  const { data: other } = await sb.from('staff_profiles').select('username').eq('role', role).eq('is_active', true).maybeSingle();
  if (other) { console.error(`An active ${kind} already exists (username "${other.username}"). Only one per role is allowed.`); process.exit(1); }
  const email = `staff-${randomBytes(8).toString('hex')}@staff.homex.invalid`;
  const { data, error } = await sb.auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (error) { console.error('could not create auth user:', error.message); process.exit(1); }
  uid = data.user.id;
  const r = await sb.from('staff_profiles').insert({ user_id: uid, role, username, display_name: username, is_active: true });
  if (r.error) { await sb.auth.admin.deleteUser(uid); console.error('profile failed:', r.error.message); process.exit(1); }
}
await sb.from('staff_permissions').delete().eq('user_id', uid);
if (kind === 'moderator') await sb.from('staff_permissions').insert(MOD_CAPS.map((capability) => ({ user_id: uid, capability })));
// Self-test: prove the typed password really authenticates this account (password is discarded afterwards).
const { data: au } = await sb.auth.admin.getUserById(uid);
const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const login = await anon.auth.signInWithPassword({ email: au.user.email, password: pw });
if (login.error || login.data.user?.id !== uid) { console.error('WARNING: account created but the password self-test FAILED.'); process.exit(1); }
await anon.auth.signOut();
console.log(`Authentication self-test passed for ${username}.`);
if (randomTo) {
  let all = {};
  try { all = JSON.parse(fs.readFileSync(randomTo, 'utf8')); } catch { /* new file */ }
  all[username] = pw;
  fs.writeFileSync(randomTo, JSON.stringify(all), { mode: 0o600 });
}
console.log(`OK: ${kind} account "${username}" is ready. Sign in at the admin login with that username and the password you just typed.`);
