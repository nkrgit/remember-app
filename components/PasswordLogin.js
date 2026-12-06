'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

// Email + password, no confirmation email (so no email limits apply).
export default function PasswordLogin() {
  const [mode, setMode] = useState('signup');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const sb = supabaseBrowser();
  const input = { minHeight: 44, border: '1px solid var(--line)', borderRadius: 12, padding: '0 12px', fontSize: 16, background: '#fff' };

  const submit = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email address.');
    if (pw.length < 6) return setErr('Use at least 6 characters for the password.');
    setBusy(true); setErr('');
    const res = mode === 'signup'
      ? await sb.auth.signUp({ email, password: pw })
      : await sb.auth.signInWithPassword({ email, password: pw });
    setBusy(false);
    if (res.error) {
      const m = res.error.message || '';
      if (/already registered|already exists/i.test(m)) { setMode('signin'); return setErr('You already have an account. Sign in instead.'); }
      if (/invalid login/i.test(m)) return setErr('Email or password is wrong.');
      return setErr(m);
    }
    if (!res.data.session) return setErr('Account created. Sign in to continue.');
    location.href = '/';
  };

  return (
    <form onSubmit={submit} style={{ marginTop: 18 }}>
      <p className="muted" style={{ margin: '0 0 6px', fontWeight: 600 }}>{mode === 'signup' ? 'Or create an account' : 'Or sign in'}</p>
      <label className="f"><span>Email</span><input type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} style={input} /></label>
      <label className="f"><span>Password</span><input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} style={input} /></label>
      <button type="submit" className="pri" disabled={busy} style={{ width: '100%' }}>{busy ? 'One moment…' : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
      <button type="button" onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setErr(''); }} style={{ width: '100%', marginTop: 6, border: 0, background: 'transparent' }}>
        {mode === 'signup' ? 'I already have an account' : 'New here? Create an account'}
      </button>
      {mode === 'signin' && (
        <button type="button" disabled={busy} style={{ width: '100%', border: 0, background: 'transparent', color: 'var(--mute)' }}
          onClick={async () => {
            if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Type your email above first.');
            setBusy(true); setErr(''); setNote('');
            const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/reset` });
            setBusy(false);
            if (error) return setErr(/rate/i.test(error.message) ? 'Too many emails sent. Try again in an hour.' : error.message);
            setNote('If that email has an account, a reset link is on its way. Check spam too.');
          }}>Forgot password?</button>
      )}
      <p className="err">{err}</p>
      {note && <p className="muted">{note}</p>}
    </form>
  );
}
