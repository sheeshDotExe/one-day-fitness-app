import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const apiKey = process.env.MUSCLEWIKI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'Missing MUSCLEWIKI_API_KEY' }, { status: 500 });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q')?.trim() ?? '';
  const limitRaw = Number(searchParams.get('limit') ?? '50');
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 50;

  if (q.length < 2) {
    return NextResponse.json({ error: 'Search must be at least 2 characters.' }, { status: 400 });
  }

  const upstream = new URL('https://api.musclewiki.com/search');
  upstream.searchParams.set('q', q);
  upstream.searchParams.set('limit', String(limit));

  for (const key of ['difficulty', 'category', 'gender', 'muscles', 'force', 'mechanic']) {
    const value = searchParams.get(key)?.trim();
    if (value) upstream.searchParams.set(key, value);
  }

  const res = await fetch(upstream.toString(), {
    headers: {
      'X-API-Key': apiKey,
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'application/json',
    },
  });
}
