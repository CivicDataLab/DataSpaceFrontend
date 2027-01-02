// A plain link to a backend download carries no token, so the backend cannot
// name a signed-in member. These decide which links to fetch with one instead.

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const FILE = new RegExp(
  `^(download/(resource|chart|chart_image)/${ID}|publications/blocks/${ID}/download/?)$`,
  'i'
);

export function isBackendDownload(href: string, backendUrl: string) {
  const base = `${backendUrl.replace(/\/+$/, '')}/api/`;
  return (
    Boolean(backendUrl) &&
    href.startsWith(base) &&
    FILE.test(href.slice(base.length))
  );
}

/** Asks for a redirecting download's address as JSON instead of the redirect. */
export const linkRequest = (href: string) => `${href}?link=1`;

/** The name the server gave the file. */
export function fileNameFrom(disposition: string | null) {
  const encoded = /filename\*=utf-8''([^;]+)/i.exec(disposition ?? '')?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      // A broken escape: fall through to the plain name.
    }
  }
  return /filename="?([^";]+)"?/i.exec(disposition ?? '')?.[1] ?? 'download';
}

type Browser = {
  fetch: typeof fetch;
  go: (url: string) => void;
  save: (blob: Blob, disposition: string | null) => void;
  fail: (message: string) => void;
  close: () => void;
};

export async function download(
  href: string,
  token: string | undefined,
  browser: Browser
) {
  if (!token) return browser.go(href);

  let response: Response;
  try {
    response = await browser.fetch(linkRequest(href), {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // No answer from the server, so nothing was recorded yet.
    browser.fail('Trying the direct download instead.');
    return browser.go(href);
  }

  // Once the server has answered, never ask again: one click, one download.
  try {
    if (!response.ok) throw new Error(response.statusText);
    if (response.headers.get('content-type')?.includes('application/json')) {
      const { url } = (await response.json()) as { url?: string };
      if (!url) throw new Error('No link');
      // Large files go straight from storage to the browser.
      return browser.go(url);
    }
    browser.save(
      await response.blob(),
      response.headers.get('content-disposition')
    );
  } catch {
    browser.close();
    browser.fail('Could not download this file. Please try again.');
  }
}
