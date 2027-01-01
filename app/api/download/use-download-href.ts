'use client';

import { useSession } from 'next-auth/react';

import { signedInDownloadHref } from './link';

/** Signed-out visitors keep the plain backend link. */
export function useDownloadHref() {
  const { status } = useSession();
  return (href: string) =>
    status === 'authenticated'
      ? signedInDownloadHref(href, process.env.NEXT_PUBLIC_BACKEND_URL ?? '')
      : href;
}
