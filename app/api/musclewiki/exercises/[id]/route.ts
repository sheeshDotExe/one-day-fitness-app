import { NextRequest, NextResponse } from 'next/server';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const apiKey = process.env.MUSCLEWIKI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'Missing MUSCLEWIKI_API_KEY' }, { status: 500 });
  }

  const { id } = await params;
  const upstream = `https://api.musclewiki.com/exercises/${encodeURIComponent(id)}?detail=true`;
  const res = await fetch(upstream, {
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
