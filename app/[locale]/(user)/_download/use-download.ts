'use client';

import type { MouseEvent } from 'react';
import { getSession, useSession } from 'next-auth/react';
import { toast } from 'opub-ui';

import { download, fileNameFrom, isBackendDownload } from './download';

function openBlob(blob: Blob, filename: string | null, tab: Window | null) {
  const url = URL.createObjectURL(blob);
  if (tab) {
    tab.location.href = url;
  } else {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileNameFrom(filename);
    link.click();
  }
  // The new tab or the save still needs the URL for a moment.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * For `onClickCapture` on a download link, or on whatever wraps one. Signed-out
 * visitors, other sites' files and modified clicks keep the plain link.
 * `view` opens the file in a new tab instead of saving it.
 */
export function useDownloadClick(view = false) {
  const { status } = useSession();
  return (event: MouseEvent<HTMLElement>) => {
    const href = (event.target as HTMLElement).closest('a')?.href ?? '';
    const backend = process.env.NEXT_PUBLIC_BACKEND_URL ?? '';
    if (status !== 'authenticated' || !isBackendDownload(href, backend)) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    event.stopPropagation();
    // Opened now: after the request the browser would block it as a popup.
    const tab = view ? window.open('', '_blank') : null;
    const go = (url: string) => {
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    };
    void getSession()
      .catch(() => null)
      .then((session) =>
        download(href, session?.access_token, {
          fetch: window.fetch.bind(window),
          go,
          save: (blob, disposition) => openBlob(blob, disposition, tab),
          fail: (message) => toast(message),
          close: () => tab?.close(),
        })
      );
  };
}
