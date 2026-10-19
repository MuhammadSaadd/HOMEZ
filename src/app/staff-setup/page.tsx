'use client';

import { useEffect, useState } from 'react';

/** Landing page for Supabase staff invitations / password resets: sets the password using the one-time link token. */
export default function StaffSetupPage() {
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    setToken(params.get('access_token'));
    if (window.location.hash) history.replaceState(null, '', window.location.pathname);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    if (password.length < 12) {
      setState('error');
      setMessage('Use at least 12 characters.');
      return;
    }
    setState('saving');
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/user`, {
        method: 'PUT',
        headers: {
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) throw new Error('rejected');
      setPassword('');
      setState('done');
    } catch {
      setState('error');
      setMessage('This link is invalid or expired. Ask the owner to send a new invitation.');
    }
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-4 text-xl font-semibold">Set your homeX staff password</h1>
      {state === 'done' ? (
        <p role="status">Password saved. You can now sign in to the admin area.</p>
      ) : !token ? (
        <p role="alert">Open this page from the link in your invitation email.</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label htmlFor="pw" className="block text-sm font-medium">New password (12+ characters)</label>
          <input id="pw" type="password" autoComplete="new-password" required minLength={12} value={password}
            onChange={(e) => setPassword(e.target.value)} className="w-full rounded border px-3 py-2" />
          {state === 'error' && <p role="alert" className="text-sm text-red-700">{message}</p>}
          <button type="submit" disabled={state === 'saving'} className="rounded bg-black px-4 py-2 text-white disabled:opacity-60">
            Save password
          </button>
        </form>
      )}
    </main>
  );
}
