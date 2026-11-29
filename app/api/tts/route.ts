import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text) {
    return NextResponse.json({ error: 'Missing text' }, { status: 400 });
  }

  // Connect your free or local neural TTS service here and return audio/* bytes,
  // or return 501 so speakScrollText falls back to browser speech synthesis.
  return NextResponse.json(
    { error: 'No external TTS backend configured; using browser speech fallback.' },
    { status: 501 }
  );
}
