'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

// Passwordless email: we send a 6-digit code, the user types it in. No passwords.
export default function EmailCode() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const sb = supabaseBrowser();

  const send = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email address.');
    setBusy(true); setErr('');
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: `${location.origin}/auth/callback?next=/` } });
    setBusy(false);
    if (error) return setErr(error.message.includes('rate') ? 'Too many codes sent. Wait a minute and try again.' : error.message);
    setSent(true);
  };

  const verify = async (e) => {
    e.preventDefault();
    if (!/^\d{6,8}$/.test(code.trim())) return setErr('Enter the code from the email.');
    setBusy(true); setErr('');
    const { error } = await sb.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) return setErr('That code didn’t work. Check it, or send a new one.');
    location.href = '/';
  };

  return !sent ? (
    <form onSubmit={send} style={{ marginTop: 14 }}>
      <label className="f"><span>Or use your email</span>
        <input type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={email}
          onChange={(e) => { setEmail(e.target.value); setErr(''); }}
          style={{ minHeight: 44, border: '1px solid var(--line)', borderRadius: 12, padding: '0 12px', fontSize: 16, background: '#fff' }} />
      </label>
      <button type="submit" disabled={busy} style={{ width: '100%' }}>{busy ? 'Sending…' : 'Email me a code'}</button>
      <p className="err">{err}</p>
    </form>
  ) : (
    <form onSubmit={verify} style={{ marginTop: 14 }}>
      <label className="f"><span>Check {email}: type the code, or tap the link in the email</span>
        <input type="text" autoComplete="one-time-code" inputMode="numeric" maxLength={8} placeholder="123456" value={code}
          onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setErr(''); }}
          style={{ minHeight: 52, border: '1px solid var(--line)', borderRadius: 12, padding: '0 12px', fontSize: 24, letterSpacing: 6, textAlign: 'center', background: '#fff' }} />
      </label>
      <button type="submit" className="pri" disabled={busy} style={{ width: '100%' }}>{busy ? 'Checking…' : 'Verify and continue'}</button>
      <button type="button" onClick={() => { setSent(false); setCode(''); setErr(''); }} style={{ width: '100%', marginTop: 8, border: 0, background: 'transparent' }}>Use a different email</button>
      <p className="err">{err}</p>
    </form>
  );
}
