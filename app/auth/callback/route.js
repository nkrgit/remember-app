import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

// Google sends the user back here; we swap the code for a session.
export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const next = url.searchParams.get('next') || '/';
  if (code) {
    const supabase = await supabaseServer();
    await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL(next.startsWith('/') ? next : '/', url.origin));
}
