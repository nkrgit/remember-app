import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { supabaseServer } from '@/lib/supabase/server';
import { parserPrompt, validateMemories } from '@/lib/memory';

// Splits one saved entry into memories with Claude and stores them.
// The Claude key never leaves the server.
export async function POST(request) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });

  const { entryId, weekday } = await request.json();
  const { data: entry, error } = await supabase.from('entries').select('*').eq('id', entryId).single();
  if (error || !entry) return NextResponse.json({ error: 'Entry not found' }, { status: 404 });

  let memories = null;
  if (process.env.ANTHROPIC_API_KEY) {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    for (let attempt = 0; attempt < 2 && !memories; attempt++) {
      try {
        const res = await client.messages.create({
          model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
          max_tokens: 1500,
          messages: [{ role: 'user', content: parserPrompt(entry.transcript, entry.entry_date, weekday || '') }],
        });
        const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
        const json = JSON.parse(text.match(/\[[\s\S]*\]/)[0]);
        memories = validateMemories(json, entry.transcript, entry.entry_date);
      } catch (e) {
        console.error('parse attempt failed', attempt, e?.message);
      }
    }
  }

  // Fallback from the README: the whole entry as one neutral memory with no recap (never activated).
  const fallback = !memories;
  if (fallback) memories = [{ event_date: entry.entry_date, event_type: 'other', recap: null, source_text: entry.transcript, emotion: 'neutral' }];

  const rows = memories.map((m) => ({ ...m, entry_id: entry.id, user_id: user.id, emotion_set_by: 'ai' }));
  const { data: saved, error: insErr } = await supabase.from('memories').insert(rows).select();
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
  return NextResponse.json({ memories: saved, fallback });
}
