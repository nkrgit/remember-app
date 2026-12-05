import { z } from 'zod';

export const EVENT_TYPES = ['social', 'family', 'outdoors', 'food_drink', 'work_study', 'health_fitness', 'travel', 'hobby', 'reflection', 'other'];
export const EMOTIONS = ['positive', 'negative', 'neutral'];

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDay = (s) => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
export const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);

// "How long ago" wording from the README table.
export function ago(eventDate, today) {
  const d = daysBetween(eventDate, today);
  if (d <= 0) return 'Earlier today';
  if (d === 1) return 'Yesterday';
  if (d < 7) return `${d} days ago`;
  if (d < 30) { const w = Math.floor(d / 7); return w === 1 ? 'A week ago' : `${w} weeks ago`; }
  if (d < 365) { const m = Math.floor(d / 30); return m === 1 ? 'A month ago' : `${m} months ago`; }
  const y = Math.floor(d / 365); return y === 1 ? 'A year ago' : `${y} years ago`;
}
export const activationMessage = (m, today) => `${ago(m.event_date, today)}, ${m.recap}.`;

// On time within 60 min of the prompt, or until the window ends, whichever is later.
export function isLate(promptedAtISO, windowEnd, now = new Date()) {
  const p = new Date(promptedAtISO);
  const end = new Date(p);
  const [h, m] = windowEnd.split(':').map(Number);
  end.setHours(h, m, 0, 0);
  return now > new Date(Math.max(p.getTime() + 60 * 60000, end.getTime()));
}

const MemorySchema = z.object({
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  event_type: z.enum(EVENT_TYPES),
  recap: z.string().min(3).max(200),
  source_text: z.string().min(1),
  emotion: z.enum(EMOTIONS),
});
export const ParserOutput = z.array(MemorySchema).min(1).max(12);

const norm = (s) => s.replace(/\s+/g, ' ').trim();

// Schema + "source_text must appear word for word" + date never after the entry.
export function validateMemories(raw, transcript, entryDate) {
  const parsed = ParserOutput.parse(raw);
  return parsed.map((m) => {
    if (!norm(transcript).includes(norm(m.source_text))) throw new Error('source_text not in entry');
    return { ...m, recap: m.recap.trim().replace(/\.$/, ''), event_date: m.event_date > entryDate ? entryDate : m.event_date };
  });
}

export function parserPrompt(transcript, entryDate, weekday) {
  return `You split one diary entry into memories and label them. Reply with ONLY a JSON array, no prose.
The entry's date is ${entryDate} (${weekday}).
Rules:
- One memory = one event: something that happened at one time, roughly one place or the same people. Split separate events; keep details of the same event together. When in doubt, keep together.
- A thought, feeling or plan that is not an event becomes one memory with event_type "reflection", dated the entry's date.
- Only use what the user said. Never add people, places or details. No interpretation, no advice.
Each item:
{"event_date":"YYYY-MM-DD" (resolve "yesterday"/"on Saturday" against the entry date, never later than it; otherwise the entry date),
 "event_type": one of ${EVENT_TYPES.join(', ')},
 "recap": a short line, second person, past tense, lowercase start, e.g. "you had a coffee with your high school friend",
 "source_text": the EXACT words copied from the entry for this memory,
 "emotion": "positive" | "negative" | "neutral" — how the user described it. Mixed or unclear = neutral. Only clearly good = positive.}
Entry:
"""${transcript}"""`;
}
