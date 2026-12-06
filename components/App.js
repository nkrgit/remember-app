'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { supabaseBrowser } from '@/lib/supabase/client';
import { ago, activationMessage, isLate, ymd, EMOTIONS, sentence } from '@/lib/memory';
import { DEMO } from '@/lib/demo';
import LanternMark from '@/components/LanternMark';

const OFTEN = [[1, 'Once a week'], [2, 'Twice a week'], [3, 'Three times a week'], [7, 'Every day']];
const hhmm = (t) => (t || '').slice(0, 5);

function nextPromptText(s) {
  if (!s) return '';
  if (s.prompt_paused) return 'Daily prompt paused';
  return s.prompt_mode === 'set_time' ? `Next prompt: ${hhmm(s.window_start)} each day` : `Next prompt: a random moment between ${hhmm(s.window_start)} and ${hhmm(s.window_end)}`;
}

export default function App({ view }) {
  const sb = useRef(null);
  if (!sb.current) sb.current = supabaseBrowser();
  const db = sb.current;
  const [user, setUser] = useState(null);
  const [sched, setSched] = useState(null);
  const [entries, setEntries] = useState([]);
  const [memories, setMemories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState(null);
  const [open, setOpen] = useState(null);
  const today = ymd(new Date());

  const toast = useCallback((body, onTap) => {
    setNote({ body, onTap, k: Date.now() });
  }, []);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 7000); return () => clearTimeout(t); }, [note]);

  const load = useCallback(async () => {
    const { data: { user } } = await db.auth.getUser();
    if (!user) { location.href = '/onboarding'; return; }
    setUser(user);
    let { data: s } = await db.from('schedules').select('*').eq('user_id', user.id).maybeSingle();
    if (!s || !s.onboarded) {
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem('remember-onboarding') || '{}'); } catch {}
      const { data } = await db.from('schedules').upsert({ user_id: user.id, ...saved, onboarded: true }).select().single();
      s = data;
      try { localStorage.removeItem('remember-onboarding'); } catch {}
    }
    setSched(s);
    const [{ data: e }, { data: m }] = await Promise.all([
      db.from('entries').select('*').order('created_at', { ascending: false }),
      db.from('memories').select('*').order('created_at', { ascending: true }),
    ]);
    setEntries(e || []); setMemories(m || []); setLoading(false);
  }, [db]);
  useEffect(() => { load(); }, [load]);

  const updSched = async (patch) => {
    const { data, error } = await db.from('schedules').update({ ...patch, updated_at: new Date().toISOString() }).eq('user_id', user.id).select().single();
    if (error) return toast('Could not save: ' + error.message);
    setSched(data); return data;
  };

  const [lit, setLit] = useState(null);
  const [allKinds, setAllKinds] = useState(false);
  const surprise = async () => {
    const pool = memories.filter((m) => (allKinds || m.emotion === 'positive') && m.recap && !m.activated_at);
    if (!pool.length) return toast(allKinds ? 'No unseen memories left.' : 'No new good memories yet. Record a few more.');
    const m = pool[Math.floor(Math.random() * pool.length)];
    const message = activationMessage(m, today);
    const sent_at = new Date().toISOString();
    // Shown once: marked as shown when sent, whether or not it's tapped.
    const { error } = await db.from('memories').update({ activated_at: sent_at }).eq('id', m.id);
    if (error) return toast('Could not send: ' + error.message);
    const { data: act } = await db.from('activations').insert({ memory_id: m.id, message, sent_at, user_id: user.id }).select().single();
    setMemories((ms) => ms.map((x) => (x.id === m.id ? { ...x, activated_at: sent_at } : x)));
    setLit({ id: m.id, message });
    toast(message, async () => {
      if (act) await db.from('activations').update({ opened_at: new Date().toISOString() }).eq('id', act.id);
      setOpen(m.id);
    });
  };

  const promptNow = async () => {
    const s = await updSched({ pending_prompt_at: new Date().toISOString() });
    if (s) toast('What happened today? Tap to record.', () => document.getElementById('txt')?.focus());
  };

  const loadDemo = async () => {
    for (const d of DEMO) {
      const dt = new Date(); dt.setDate(dt.getDate() - d.daysAgo);
      const day = ymd(dt);
      const { data: e, error } = await db.from('entries').insert({ user_id: user.id, entry_date: day, created_at: `${day}T20:41:00`, source: 'prompted', input_type: 'voice', transcript: d.text, is_demo: true }).select().single();
      if (error) return toast('Demo load failed: ' + error.message);
      await db.from('memories').insert(d.memories.map(([event_type, recap, source_text, emotion]) => ({ user_id: user.id, entry_id: e.id, event_date: day, event_type, recap, source_text, emotion })));
    }
    await load(); toast(`Demo diary loaded: ${DEMO.length} made-up entries.`);
  };

  if (loading) return <p className="muted">Loading your diary…</p>;

  const props = { db, user, sched, entries, memories, today, toast, setOpen, reload: load };
  return (
    <>
      <div className="top"><div className="brand">Lantern<i>.</i></div>
        <button style={{ minHeight: 36 }} onClick={async () => { await db.auth.signOut(); location.href = '/onboarding'; }}>Sign out</button></div>
      {view === 'today' && <Today {...props} surprise={surprise} promptNow={promptNow} loadDemo={loadDemo} lit={lit} allKinds={allKinds} setAllKinds={setAllKinds} />}
      {view === 'diary' && <Diary {...props} />}
      {view === 'settings' && <Settings {...props} updSched={updSched} />}
      <nav className="tabs">
        {[['/', 'today', 'Today'], ['/diary', 'diary', 'Diary'], ['/settings', 'settings', 'Settings']].map(([h, v, l]) => (
          <Link key={v} href={h} className={view === v ? 'on' : ''}>{l}</Link>
        ))}
      </nav>
      {note && <div className="notif show" onClick={() => { setNote(null); note.onTap && note.onTap(); }}><small>Lantern · now</small><div>{note.body}</div></div>}
      {open && <MemoryCard id={open} {...props} setMemories={setMemories} close={() => setOpen(null)} />}
    </>
  );
}

function Print({ m, onOpen }) {
  return (
    <button className="print" onClick={() => onOpen(m.id)}>
      <span className={`chip c-${m.emotion}`}>{{ positive: 'good', negative: 'tough', neutral: 'neutral' }[m.emotion]}</span>
      {(m.tags && m.tags.length ? m.tags.slice(0, 3) : [m.event_type.replace('_', ' & ')]).map((t) => <span key={t} className="chip t">{t}</span>)}
      {m.activated_at && <span className="chip t">shown</span>}
      <div className="rc">{sentence(m.recap) || 'Saved as a whole entry.'}</div>
      <div className="muted">{m.event_date}</div>
    </button>
  );
}

function useRecorder() {
  const [on, setOn] = useState(false);
  const [interim, setInterim] = useState('');
  const rec = useRef(null), media = useRef(null), chunks = useRef([]), blob = useRef(null), finalCb = useRef(null), live = useRef('');
  const supported = typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  const start = async (onFinal) => {
    finalCb.current = onFinal; blob.current = null; chunks.current = [];
    // Audio for storage (README: keep audio so the user can replay their tone).
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.onstop = () => { blob.current = new Blob(chunks.current, { type: mr.mimeType || 'audio/webm' }); stream.getTracks().forEach((t) => t.stop()); };
      mr.start(); media.current = mr;
    } catch { media.current = null; }
    // Free browser speech-to-text.
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = navigator.language || 'en-US';
      r.onresult = (ev) => {
        let liveText = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const t = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) finalCb.current?.(t.trim()); else liveText += t;
        }
        live.current = liveText; setInterim(liveText);
      };
      r.onend = () => {
        // Words still "in progress" when the user tapped Stop would be lost: keep them.
        if (live.current.trim()) finalCb.current?.(live.current.trim());
        live.current = ''; setOn(false); setInterim('');
      };
      r.start(); rec.current = r;
    }
    setOn(true);
  };
  const stop = () => new Promise((res) => {
    const r = rec.current;
    if (r) { const prevEnd = r.onend; r.onend = (e) => { prevEnd && prevEnd(e); }; r.stop(); }
    const mr = media.current;
    if (mr && mr.state !== 'inactive') { const prev = mr.onstop; mr.onstop = (e) => { prev(e); setOn(false); res(blob.current); }; mr.stop(); }
    else { setOn(false); res(blob.current); }
  });
  return { on, interim, start, stop, supported, getBlob: () => blob.current };
}

function Today({ db, user, sched, memories, entries, today, toast, setOpen, reload, surprise, promptNow, loadDemo, lit, allKinds, setAllKinds }) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [voice, setVoice] = useState(false);
  const r = useRecorder();
  const todays = memories.filter((m) => entries.find((e) => e.id === m.entry_id && e.entry_date === today));
  const pending = sched?.pending_prompt_at;

  const draftRef = useRef('');
  useEffect(() => { draftRef.current = draft; }, [draft]);
  const toggle = async () => {
    if (r.on) {
      await r.stop();
      // Give the browser a moment to deliver the last words, then save automatically.
      setTimeout(() => { if (draftRef.current.trim()) saveRef.current(); }, 700);
      return;
    }
    setVoice(true);
    r.start((t) => setDraft((d) => (d ? d.trimEnd() + ' ' : '') + t));
  };

  const saveRef = useRef(null);
  const save = async () => {
    const text = (draftRef.current || draft).trim();
    if (!text) return setErr('Say or type something first.');
    setBusy(true); setErr('');
    const audio = r.on ? await r.stop() : r.getBlob();
    const now = new Date();
    const row = {
      user_id: user.id, entry_date: today, source: pending ? 'prompted' : 'self_started', prompted_at: pending || null,
      is_late: pending ? isLate(pending, hhmm(sched.window_end), now) : false, input_type: voice ? 'voice' : 'text', transcript: text,
    };
    const { data: e, error } = await db.from('entries').insert(row).select().single();
    if (error) { setBusy(false); return setErr(error.message); }
    if (audio && voice) {
      const path = `${user.id}/${e.id}.webm`;
      const up = await db.storage.from('audio').upload(path, audio, { contentType: audio.type });
      if (!up.error) await db.from('entries').update({ audio_path: path }).eq('id', e.id);
    }
    if (pending) await db.from('schedules').update({ pending_prompt_at: null }).eq('user_id', user.id);
    const res = await fetch('/api/parse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entryId: e.id, weekday: now.toLocaleDateString('en', { weekday: 'long' }) }) });
    const out = await res.json().catch(() => ({}));
    setDraft(''); setVoice(false); setBusy(false);
    await reload();
    if (!res.ok) return toast('Saved, but splitting failed: ' + (out.error || res.status));
    toast(out.fallback ? 'Saved as one memory (the parser could not split it).' : `Saved as ${out.memories.length} memor${out.memories.length > 1 ? 'ies' : 'y'}${row.is_late ? ' · marked late' : ''}.`);
  };

  saveRef.current = save;
  return (
    <main>
      <LanternMark />
      <h1>{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
      {pending ? (
        <div className="prompt"><b>What happened today?</b><div className="muted">Prompt arrived at {new Date(pending).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · your next entry answers it</div></div>
      ) : <p className="muted">{nextPromptText(sched)}</p>}
      <div className="card rec">
        {r.supported && <button className={`mic${r.on ? ' on' : ''}`} onClick={toggle}>{r.on ? 'Stop' : 'Talk'}</button>}
        <span className="muted">{r.supported ? (r.on ? 'Listening… tap Stop and it saves itself.' : 'Tap, talk for a minute, tap Stop.') : 'Voice needs Chrome or Safari. Type instead.'}</span>
        <textarea id="txt" aria-label="Diary entry" placeholder="I had a walk in the park and a coffee with my high school friend…"
          value={draft + (r.interim ? ' ' + r.interim : '')} onChange={(e) => { setDraft(e.target.value); setErr(''); }} />
        <div className="row" style={{ width: '100%' }}><button className="pri" disabled={busy} onClick={save}>{busy ? 'Splitting into memories…' : 'Save entry'}</button></div>
        <p className="err">{err}</p>
      </div>
      <div className="card" style={{ background: '#FFFFFF' }}>
        <h2 style={{ fontSize: 20 }}>Shed a light on a memory</h2>
        <p className="muted" style={{ margin: '4px 0 12px' }}>{allKinds ? 'From all your memories, never the same one twice.' : 'Only your good moments, never the same one twice.'}</p>
        {lit && (
          <button className="print" onClick={() => setOpen(lit.id)} style={{ boxShadow: '0 10px 40px rgba(217,119,11,.22)' }}>
            <div className="muted" style={{ fontSize: 12, fontWeight: 700 }}>FROM YOUR LANTERN</div>
            <div className="rc">{lit.message}</div>
          </button>
        )}
        <div className="row"><button className="pri" onClick={surprise}>Surprise me now</button></div>
        <label className="row" style={{ marginTop: 10, fontSize: 14 }}><input type="checkbox" checked={allKinds} onChange={(e) => setAllKinds(e.target.checked)} /> Include all memories, not just the good ones</label>
      </div>
      <p className="sec">Today, in your words</p>
      {todays.length ? todays.map((m) => <Print key={m.id} m={m} onOpen={setOpen} />) : <p className="muted">Nothing yet today.</p>}
      {!entries.length && (
        <div className="card"><b>Empty diary?</b><p className="muted">Load 4 weeks of made-up entries to try Surprise me straight away.</p><button onClick={loadDemo}>Load demo diary</button></div>
      )}
    </main>
  );
}

function Diary({ entries, memories, setOpen }) {
  const waiting = memories.filter((m) => m.emotion === 'positive' && m.recap && !m.activated_at).length;
  const days = [...new Set(entries.map((e) => e.entry_date))].sort().reverse();
  return (
    <main>
      <h1>Diary</h1>
      <p className="muted">{entries.length} entries · {memories.length} memories · {waiting} good ones waiting to come back</p>
      {days.length ? days.map((day) => {
        const es = entries.filter((e) => e.entry_date === day);
        const ms = memories.filter((m) => es.some((e) => e.id === m.entry_id));
        const count = (k) => ms.filter((m) => m.emotion === k).length;
        return (
          <div className="card" key={day}>
            <h2 style={{ fontSize: 20 }}>{new Date(day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            <p className="muted" style={{ margin: '2px 0 8px' }}>{count('positive')} good · {count('negative')} tough · {count('neutral')} neutral{es.some((e) => e.is_demo) ? ' · made-up demo' : ''}</p>
            {es.map((e) => <p key={e.id} style={{ margin: '6px 0', fontSize: 15 }}>{sentence(e.transcript)}</p>)}
            {ms.map((m) => <Print key={m.id} m={m} onOpen={setOpen} />)}
          </div>
        );
      }) : <p className="muted">No entries yet. Record one from Today.</p>}
    </main>
  );
}

function MemoryCard({ id, db, memories, entries, today, setMemories, close }) {
  const m = memories.find((x) => x.id === id);
  const [sure, setSure] = useState(false);
  const [audioUrl, setAudioUrl] = useState(null);
  const e = m && entries.find((x) => x.id === m.entry_id);
  useEffect(() => {
    if (e?.audio_path) db.storage.from('audio').createSignedUrl(e.audio_path, 300).then(({ data }) => data && setAudioUrl(data.signedUrl));
  }, [e?.audio_path, db]);
  if (!m) return null;
  const setEmotion = async (emotion) => {
    setMemories((ms) => ms.map((x) => (x.id === id ? { ...x, emotion, emotion_set_by: 'user' } : x)));
    await db.from('memories').update({ emotion, emotion_set_by: 'user' }).eq('id', id);
  };
  const del = async () => {
    if (!sure) return setSure(true);
    await db.from('memories').delete().eq('id', id);
    setMemories((ms) => ms.filter((x) => x.id !== id)); close();
  };
  return (
    <div className="sheet" onClick={(ev) => ev.target === ev.currentTarget && close()}>
      <div role="dialog" aria-label="Memory card">
        <p className="muted">{ago(m.event_date, today)} · {m.event_date}</p>
        <h2>{sentence(m.recap) || 'Saved as a whole entry.'}</h2>
        {m.tags && m.tags.length > 0 && <p style={{ margin: '8px 0 0' }}>{m.tags.map((t) => <span key={t} className="chip t">{t}</span>)}</p>}
        <div className="quote">“{m.source_text}”</div>
        {audioUrl && <audio controls src={audioUrl} style={{ width: '100%' }} />}
        <label className="f"><span>How it felt (your call)</span>
          <div className="seg">{EMOTIONS.map((x) => <label key={x}><input type="radio" name="em" checked={m.emotion === x} onChange={() => setEmotion(x)} /><span>{x}</span></label>)}</div>
        </label>
        <p className="muted">{m.emotion_set_by === 'user' ? 'Label set by you, never overwritten.' : 'Label suggested by AI.'}{m.activated_at ? " Already brought back once, it won't come back again." : ''}</p>
        {e && <details><summary className="muted">Full entry{e.is_late ? ' · late' : ''}</summary><p>{sentence(e.transcript)}</p></details>}
        <div className="row" style={{ marginTop: 16 }}><button onClick={del}>{sure ? 'Tap again to delete' : 'Delete memory'}</button><button className="pri" onClick={close}>Done</button></div>
      </div>
    </div>
  );
}

function Settings({ db, user, sched, updSched, entries, memories, toast, reload }) {
  const [s, setS] = useState({ ...sched, window_start: hhmm(sched.window_start), window_end: hhmm(sched.window_end) });
  const [err, setErr] = useState('');
  const [sure, setSure] = useState(false);
  const up = (k) => (v) => setS({ ...s, [k]: v });
  const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const saveIt = async () => {
    if (mins(s.window_end) <= mins(s.window_start)) return setErr('Pick an end time after the start time.');
    setErr('');
    const { window_start, window_end, prompt_mode, activation_mode, per_week, prompt_paused, activation_paused } = s;
    if (await updSched({ window_start, window_end, prompt_mode, activation_mode, per_week, prompt_paused, activation_paused })) toast('Settings saved.');
  };
  const wipe = async () => {
    if (!sure) return setSure(true);
    await db.from('entries').delete().eq('user_id', user.id);
    await reload(); setSure(false); toast('Your diary was deleted.');
  };
  return (
    <main>
      <h1>Settings</h1>
      <div className="card"><h2>Daily prompt</h2>
        <div className="g2">
          <label className="f"><span>From</span><input type="time" value={s.window_start} onChange={(e) => up('window_start')(e.target.value)} /></label>
          <label className="f"><span>Until</span><input type="time" value={s.window_end} onChange={(e) => up('window_end')(e.target.value)} /></label>
        </div>
        <div className="seg">{[['set_time', 'Set time'], ['random', 'Random']].map(([v, l]) => <label key={v}><input type="radio" name="pm" checked={s.prompt_mode === v} onChange={() => up('prompt_mode')(v)} /><span>{l}</span></label>)}</div>
        <label className="row" style={{ marginTop: 12 }}><input type="checkbox" checked={s.prompt_paused} onChange={(e) => up('prompt_paused')(e.target.checked)} /> Pause the daily prompt</label>
      </div>
      <div className="card"><h2>Good memories</h2>
        <div className="seg" style={{ margin: '12px 0' }}>{[['random', 'Surprise me'], ['set_time', 'Pick a time']].map(([v, l]) => <label key={v}><input type="radio" name="am" checked={s.activation_mode === v} onChange={() => up('activation_mode')(v)} /><span>{l}</span></label>)}</div>
        <label className="f"><span>How often</span><select value={s.per_week} onChange={(e) => up('per_week')(+e.target.value)}>{OFTEN.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select></label>
        <label className="row"><input type="checkbox" checked={s.activation_paused} onChange={(e) => up('activation_paused')(e.target.checked)} /> Pause good-memory reminders</label>
      </div>
      <p className="err">{err}</p>
      <button className="pri" style={{ width: '100%' }} onClick={saveIt}>Save settings</button>
      <div className="card"><h2>Your data</h2><p className="muted">Every user sees only their own diary.</p>
        <div className="row">
          <button onClick={() => navigator.clipboard.writeText(JSON.stringify({ schedule: sched, entries, memories }, null, 2)).then(() => toast('Export copied.'), () => toast('Copy was blocked by the browser.'))}>Copy export (JSON)</button>
          <button onClick={wipe}>{sure ? 'Tap again: this cannot be undone' : 'Delete my diary'}</button>
        </div>
      </div>
    </main>
  );
}
