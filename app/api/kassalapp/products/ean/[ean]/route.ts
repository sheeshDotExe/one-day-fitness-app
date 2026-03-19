import { NextResponse } from 'next/server';

const baseUrl = 'https://kassal.app/api/v1';

export async function GET(_: Request, context: { params: Promise<{ ean: string }> }) {
  const token = process.env.KASSALAPP_API_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'Missing KASSALAPP_API_TOKEN in environment.' }, { status: 500 });
  }

  const { ean } = await context.params;
  const response = await fetch(`${baseUrl}/products/ean/${encodeURIComponent(ean)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });

  const payload = await response.json().catch(() => ({ error: 'Invalid response from Kassalapp.' }));
  if (!response.ok) {
    return NextResponse.json({ error: payload.message ?? 'Kassalapp request failed.', details: payload }, { status: response.status });
  }

  return NextResponse.json(payload);
}
