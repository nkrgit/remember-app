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
  tags: z.array(z.string().min(1).max(40)).max(8).optional(),
});
export const ParserOutput = z.array(MemorySchema).min(1).max(12);

// Compare words only: case, punctuation and spacing don't matter (voice transcripts are messy).
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9\u00c0-\uffff]+/g, ' ').trim();

// Schema check per item; an item whose source_text isn't in the entry is dropped, not the whole batch.
export function validateMemories(raw, transcript, entryDate) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.memories) ? raw.memories : [];
  const T = norm(transcript);
  const ok = [];
  for (const item of list) {
    const r = MemorySchema.safeParse(item);
    if (!r.success) continue;
    const m = r.data;
    if (!T.includes(norm(m.source_text))) continue;
    const tags = [...new Set((m.tags || []).map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 8);
    ok.push({ ...m, tags, recap: m.recap.trim().replace(/\.$/, ''), event_date: m.event_date > entryDate ? entryDate : m.event_date });
  }
  if (!ok.length) throw new Error('no valid memories');
  return ok.slice(0, 12);
}

export function parserPrompt(transcript, entryDate, weekday) {
  return `You split one diary entry into memories and label them. Reply with ONLY a JSON object, no prose: {"clean_transcript": "...", "memories": [...]}.
"clean_transcript": the entry with proper grammar, capitalization and punctuation added. Change no words except obvious speech-to-text errors; do not add or remove content.
The entry's date is ${entryDate} (${weekday}).
Rules:
- Split the entry into ONE MEMORY PER DISTINCT THING the user mentions: each separate event, activity, encounter, or moment.
- If one event contains parts the user felt DIFFERENTLY about, split those parts too, so each memory has a single clear feeling.
  Example: "I had a horrible time at the hackathon, there was no lunch, but I met great people and learned about vibe coding" -> 3 memories:
  "there was no lunch at the hackathon" (negative), "you met great people at the hackathon" (positive), "you learned about vibe coding" (positive).
  Example: "I went swimming and thought about old friends I miss" -> 2 memories: "you went swimming" (neutral), "you thought about old friends you miss" (negative, reflection).
- Keep together only details that are truly the same moment with the same feeling.
- A FEELING IS A LABEL, NOT A MEMORY. "It felt really nice", "I was so happy", "it was great" describe the event they follow: attach them to that event's emotion and never make a memory out of the feeling alone.
- Every recap must say WHAT HAPPENED, using the concrete specifics the user gave (the action, who, what, where). Never write a recap about only a feeling.
  Bad: "you felt really nice". Good: "you had a long walk by the river with your sister".
  Bad: "you had a good time". Good: "you cooked pasta for your roommates".
- A thought, feeling or plan that is not an event becomes a memory with event_type "reflection", dated the entry's date.
- Only use what the user said. Never add people, places or details. No interpretation, no advice.
Each item in "memories":
{"event_date":"YYYY-MM-DD" (resolve "yesterday"/"on Saturday" against the entry date, never later than it; otherwise the entry date),
 "event_type": one of ${EVENT_TYPES.join(', ')},
 "recap": a short line naming the concrete action or event (who, what, where), second person, past tense, with proper grammar and punctuation, lowercase start unless it begins with a name, no final period, e.g. "you had a coffee with your high school friend",
 "source_text": the exact words copied from the entry for this memory (a contiguous phrase, copied verbatim),
 "emotion": "positive" | "negative" | "neutral" — how the user described it. Mixed or unclear = neutral. Only clearly good = positive.,
 "tags": as many short lowercase tags as fit (people, places, activities, foods, things, occasions), most specific first, e.g. ["dinner","friends","italian food","birthday"]. Only things the user said.}
Entry:
"""${transcript}"""`;
}

// Display helpers: proper sentence case and punctuation.
export const sentence = (t) => { if (!t) return t; const x = t.trim(); const c = x.charAt(0).toUpperCase() + x.slice(1); return /[.!?]$/.test(c) ? c : c + '.'; };
