import { NextResponse, type NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

import { backendDownloadPath } from '../link';

const PASSED_ON = ['content-type', 'content-disposition', 'content-length'];

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const path = backendDownloadPath((await params).path.join('/'));
  if (!path) return new NextResponse('Not found', { status: 404 });

  const url = `${process.env.NEXT_PUBLIC_BACKEND_URL?.replace(/\/+$/, '')}/${path}`;
  // The plain link still works, so every failure ends there.
  const plain = () => NextResponse.redirect(url);

  // Another site's link must not record a download in the member's name.
  if (request.headers.get('sec-fetch-site') === 'cross-site') return plain();

  // Read only: refreshing here would spend the refresh token without saving it.
  const token = await getToken({ req: request });
  const expired = Date.now() / 1000 >= Number(token?.expires_at ?? 0);
  if (!token?.access_token || expired) return plain();

  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token.access_token}` },
      redirect: 'manual',
      cache: 'no-store',
    });
    const location = response.headers.get('location');
    if (location) {
      return NextResponse.redirect(new URL(location, url), {
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (!response.ok) return plain();

    const headers = new Headers({ 'Cache-Control': 'no-store' });
    for (const name of PASSED_ON) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    // fetch has already unpacked a compressed body, so its length is not ours.
    if (response.headers.get('content-encoding')) {
      headers.delete('content-length');
    }
    return new NextResponse(response.body, { headers });
  } catch {
    return plain();
  }
}
