import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const apiKey = process.env.MUSCLEWIKI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'Missing MUSCLEWIKI_API_KEY' }, { status: 500 });
  }

  const { searchParams } = new URL(req.url);
  const rawUrl = searchParams.get('url');
  if (!rawUrl) {
    return NextResponse.json({ error: 'Missing media url' }, { status: 400 });
  }

  let upstream: URL;
  try {
    upstream = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: 'Invalid media url' }, { status: 400 });
  }

  if (upstream.hostname !== 'api.musclewiki.com') {
    return NextResponse.json({ error: 'Only MuscleWiki media is allowed' }, { status: 400 });
  }

  const range = req.headers.get('range');
  const res = await fetch(upstream.toString(), {
    headers: {
      'X-API-Key': apiKey,
      Accept: '*/*',
      ...(range ? { Range: range } : {}),
    },
    cache: 'no-store',
  });

  return new NextResponse(res.body, {
    status: res.status,
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'application/octet-stream',
      'Accept-Ranges': res.headers.get('accept-ranges') ?? 'bytes',
      ...(res.headers.get('content-range') ? { 'Content-Range': res.headers.get('content-range')! } : {}),
      ...(res.headers.get('content-length') ? { 'Content-Length': res.headers.get('content-length')! } : {}),
      'Cache-Control': 'no-store',
    },
  });
}
