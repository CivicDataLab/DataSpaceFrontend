import { getSession, signIn } from 'next-auth/react';
import { toast } from 'opub-ui';

/**
 * Ask the backend for a short-lived URL to a resource's file.
 *
 * The download endpoint needs the Keycloak token and answers with JSON
 * (`{ url, filename }`) instead of the file, so callers can't use a plain link.
 * The URL is a presigned S3 link that expires in minutes: use it right away.
 * Returns null when nobody is signed in.
 */
export async function getResourceFileUrl(
  resourceId: string
): Promise<string | null> {
  const session = await getSession();
  if (!session?.access_token) return null;

  const response = await fetch(
    `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/download/resource/${resourceId}`,
    {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: 'no-store',
    }
  );
  if (!response.ok) {
    throw new Error(`Resource download returned ${response.status}`);
  }

  const { url } = (await response.json()) as { url: string };
  return url;
}

/** Download a resource's file, sending signed-out people to sign in first. */
export async function downloadResource(resourceId: string): Promise<void> {
  let url: string | null;
  try {
    url = await getResourceFileUrl(resourceId);
  } catch (error) {
    console.error('Failed to get a download link:', error);
    toast('Could not start the download. Try again.');
    return;
  }
  if (!url) {
    await signIn('keycloak');
    return;
  }
  // The URL carries Content-Disposition: attachment, so this saves the file
  // without leaving the page.
  window.location.assign(url);
}
