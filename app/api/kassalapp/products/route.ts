import { NextRequest, NextResponse } from 'next/server';

const baseUrl = 'https://kassal.app/api/v1';

export async function GET(request: NextRequest) {
  const token = process.env.KASSALAPP_API_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'Missing KASSALAPP_API_TOKEN in environment.' }, { status: 500 });
  }

  const params = new URLSearchParams();
  const search = request.nextUrl.searchParams.get('search');
  if (search) params.set('search', search);
  params.set('unique', request.nextUrl.searchParams.get('unique') ?? '1');
  params.set('exclude_without_ean', request.nextUrl.searchParams.get('exclude_without_ean') ?? '1');
  params.set('size', request.nextUrl.searchParams.get('size') ?? '50');
  params.set('sort', request.nextUrl.searchParams.get('sort') ?? 'price_asc');

  const response = await fetch(`${baseUrl}/products?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });

  const payload = await response.json().catch(() => ({ error: 'Invalid response from Kassalapp.' }));
  if (!response.ok) {
    return NextResponse.json({ error: payload.message ?? 'Kassalapp request failed.', details: payload }, { status: response.status });
  }

  return NextResponse.json(payload);
}
