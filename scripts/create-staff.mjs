// Invite a staff member (secure password-setup email) and assign a role.
//   node scripts/create-staff.mjs <email> <owner|moderator> "<Display Name>"
// Needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in the environment (never printed) and
// NEXT_PUBLIC_APP_URL for the invite redirect. No passwords are generated or stored by this script.
import { createClient } from '@supabase/supabase-js';

const [email, kind, displayName = ''] = process.argv.slice(2);
const MOD_CAPS = ['catalog.read', 'orders.read', 'customer_pii.read', 'inventory.adjust'];
if (!email || !['owner', 'moderator'].includes(kind)) {
  console.error('usage: node scripts/create-staff.mjs <email> <owner|moderator> "<Display Name>"');
  process.exit(2);
}
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, NEXT_PUBLIC_APP_URL: app } = process.env;
if (!url || !key || !app) { console.error('missing env'); process.exit(2); }

const sb = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await sb.auth.admin.inviteUserByEmail(email.toLowerCase(), { redirectTo: `${app.replace(/\/$/, '')}/staff-setup` });
let uid = data?.user?.id;
if (error) {
  if (!/already|registered/i.test(error.message)) { console.error('invite failed:', error.message); process.exit(1); }
  const { data: list } = await sb.auth.admin.listUsers({ page: 1, perPage: 200 });
  uid = list?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
  if (!uid) { console.error('user exists but could not be found'); process.exit(1); }
}
const role = kind === 'owner' ? 'owner' : 'employee';
let r = await sb.from('staff_profiles').upsert({ user_id: uid, role, display_name: displayName || null, is_active: true });
if (r.error) { console.error('profile failed:', r.error.message); process.exit(1); }
await sb.from('staff_permissions').delete().eq('user_id', uid);
if (kind === 'moderator') {
  r = await sb.from('staff_permissions').insert(MOD_CAPS.map((capability) => ({ user_id: uid, capability })));
  if (r.error) { console.error('permissions failed:', r.error.message); process.exit(1); }
}
console.log(`staff ready: ${email} as ${kind}${error ? ' (existing auth user; no new invite sent)' : ' (invitation email sent)'}`);
