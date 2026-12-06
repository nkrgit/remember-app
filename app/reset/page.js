'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import LanternMark from '@/components/LanternMark';

// Reached from the reset email: the link signs the user in, then they set a new password.
export default function Reset() {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const input = { minHeight: 44, border: '1px solid var(--line)', borderRadius: 12, padding: '0 12px', fontSize: 16, background: '#fff' };
  const submit = async (e) => {
    e.preventDefault();
    if (pw.length < 6) return setErr('Use at least 6 characters.');
    if (pw !== pw2) return setErr('The two passwords don’t match.');
    setBusy(true); setErr('');
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr(/session/i.test(error.message) ? 'This reset link has expired. Ask for a new one.' : error.message);
    location.href = '/';
  };
  return (
    <main>
      <div className="top"><div className="brand">Lantern<i>.</i></div></div>
      <LanternMark />
      <h2>Set a new password</h2>
      <form onSubmit={submit} style={{ marginTop: 16 }}>
        <label className="f"><span>New password</span><input type="password" autoComplete="new-password" value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} style={input} /></label>
        <label className="f"><span>Repeat it</span><input type="password" autoComplete="new-password" value={pw2} onChange={(e) => { setPw2(e.target.value); setErr(''); }} style={input} /></label>
        <button type="submit" className="pri" disabled={busy} style={{ width: '100%' }}>{busy ? 'Saving…' : 'Save password'}</button>
        <p className="err">{err}</p>
      </form>
    </main>
  );
}
