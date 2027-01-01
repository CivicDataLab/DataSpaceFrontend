// A plain link to a backend download carries no token, so the backend cannot
// name a signed-in member. Signed-in links go through app/api/download instead,
// which asks with their token and hands the browser the storage URL: no CORS,
// and large files never pass through the page or this server.

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const FILE = new RegExp(`^(resource|chart|chart_image)/${ID}$`, 'i');
const BLOCK = new RegExp(`^publications/blocks/(${ID})/download/?$`, 'i');

/** The backend path of a download, or null for anything else. */
export function backendDownloadPath(path: string): string | null {
  if (FILE.test(path)) return `api/download/${path}`;
  const block = BLOCK.exec(path)?.[1];
  return block ? `api/publications/blocks/${block}/download/` : null;
}

/** `href` through this app, when it is a download from our backend. */
export function signedInDownloadHref(href: string, backendUrl: string): string {
  const base = `${backendUrl.replace(/\/+$/, '')}/api/`;
  if (!backendUrl || !href.startsWith(base)) return href;
  const path = href.slice(base.length).replace(/^download\//, '');
  // Next redirects a trailing slash away, so leave it off.
  return backendDownloadPath(path)
    ? `/api/download/${path.replace(/\/$/, '')}`
    : href;
}
