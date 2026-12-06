'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import LanternMark from '@/components/LanternMark';
import EmailCode from '@/components/EmailCode';
import PasswordLogin from '@/components/PasswordLogin';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const OFTEN = [[1, 'Once a week'], [2, 'Twice a week'], [3, 'Three times a week'], [7, 'Every day']];
const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

function Seg({ name, value, onChange, options }) {
  return (
    <div className="seg" style={{ margin: '14px 0' }}>
      {options.map(([v, l]) => (
        <label key={v}><input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} /><span>{l}</span></label>
      ))}
    </div>
  );
}

async function google() {
  const supabase = supabaseBrowser();
  await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/auth/callback?next=/` } });
}

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [err, setErr] = useState('');
  const [s, setS] = useState({ window_start: '20:30', window_end: '21:00', prompt_mode: 'random', activation_mode: 'random', per_week: 2, activation_days: [0], activation_time: '10:00' });
  const up = (k) => (v) => setS({ ...s, [k]: v });

  const toSignUp = () => {
    // Choices wait on the device until sign-up, then get saved to the account (README rule).
    try { localStorage.setItem('remember-onboarding', JSON.stringify({ ...s, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })); } catch {}
    setStep(4);
  };

  return (
    <main>
      <div className="top"><div className="brand">Lantern<i>.</i></div><span className="muted">Step {step + 1} of 5</span></div>
      {step > 0 && <button onClick={() => { setErr(''); setStep(step - 1); }} style={{ border: 0, background: 'transparent', padding: '0 0 12px', minHeight: 36, color: 'var(--mute)' }}>← Back</button>}
      {step === 0 && <>
        <LanternMark size={72} />
        <h1>Shed some light on your day.</h1>
        <p>Just speak about your day and let Lantern guide you through the blur. Revisit the good moments from the everyday.</p>
        <button className="pri" style={{ width: '100%' }} onClick={() => setStep(1)}>Start</button>
        <button style={{ width: '100%', marginTop: 10 }} onClick={() => setStep(4)}>I already have an account</button>
      </>}
      {step === 1 && <>
        <h2>When are you free?</h2>
        <p className="muted">A minute you can usually spare, like after dinner.</p>
        <div className="g2">
          <label className="f"><span>From</span><input type="time" value={s.window_start} onChange={(e) => up('window_start')(e.target.value)} /></label>
          <label className="f"><span>Until</span><input type="time" value={s.window_end} onChange={(e) => up('window_end')(e.target.value)} /></label>
        </div>
        <p className="err">{err}</p>
        <button className="pri" style={{ width: '100%' }} onClick={() => {
          if (mins(s.window_end) <= mins(s.window_start)) return setErr('Pick an end time after the start time.');
          setErr(''); setStep(2);
        }}>Next</button>
      </>}
      {step === 2 && <>
        <h2>How should we remind you to write?</h2>
        <Seg name="pm" value={s.prompt_mode} onChange={up('prompt_mode')} options={[['set_time', `Every day at ${s.window_start}`], ['random', `Randomly, ${s.window_start}–${s.window_end}`]]} />
        <p className="muted">Both use the window you just picked. Random nudges you at a different moment each day, so you capture your day as it really is.</p>
        <button className="pri" style={{ width: '100%' }} onClick={() => setStep(3)}>Next</button>
      </>}
      {step === 3 && <>
        <h2>Shed a light on the best memories</h2>
        <p className="muted">Now and then, Lantern will remind you of a good moment you recorded.</p>
        <Seg name="am" value={s.activation_mode} onChange={up('activation_mode')} options={[['random', 'Surprise me'], ['set_time', 'Pick a time']]} />
        {s.activation_mode === 'random' ? (
          <label className="f"><span>How often?</span>
            <select value={s.per_week} onChange={(e) => up('per_week')(+e.target.value)}>{OFTEN.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select>
          </label>
        ) : (
          <div className="g2">
            <label className="f"><span>Day</span><select value={s.activation_days[0]} onChange={(e) => up('activation_days')([+e.target.value])}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
            <label className="f"><span>Time</span><input type="time" value={s.activation_time} onChange={(e) => up('activation_time')(e.target.value)} /></label>
          </div>
        )}
        <button className="pri" style={{ width: '100%' }} onClick={toSignUp}>Next</button>
      </>}
      {step === 4 && <>
        <h2>Save your schedule</h2>
        <p className="muted">Continue with Google, or use an email and password.</p>
        <button className="goog" onClick={google}>Continue with Google</button>
        {process.env.NEXT_PUBLIC_EMAIL_LOGIN === 'on' && <EmailCode />}
        <PasswordLogin />
        <p className="muted" style={{ marginTop: 14 }}>Your diary is private to your account. No sharing, no analytics on what you say.</p>
      </>}
    </main>
  );
}
