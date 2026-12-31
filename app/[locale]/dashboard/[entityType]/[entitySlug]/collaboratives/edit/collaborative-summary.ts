export type CollaborativeEditStep = 'about' | 'people' | 'content' | 'publish';

export function plainSummary(value?: string | null) {
  return (value ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isCollaborativeAboutComplete(item: {
  title?: string | null;
  summary?: string | null;
  sectors?: unknown[] | null;
  sdgs?: unknown[] | null;
}) {
  return (
    Boolean(item.title?.trim()) &&
    plainSummary(item.summary).length > 0 &&
    (item.sectors?.length ?? 0) > 0 &&
    (item.sdgs?.length ?? 0) > 0
  );
}

export function aboutEditTarget(item: {
  title?: string | null;
  summary?: string | null;
  sectors?: unknown[] | null;
  sdgs?: unknown[] | null;
}) {
  if (!item.title?.trim()) return 'collaborative-name';
  if (!plainSummary(item.summary)) return 'description';
  if ((item.sectors?.length ?? 0) === 0) return 'sectors';
  if ((item.sdgs?.length ?? 0) === 0) return 'sdgs';
  return 'basic-information';
}

/** Everything a Collaborative can connect. Any one of them makes it complete. */
export interface CollaborativeContent {
  datasets?: unknown[] | null;
  useCases?: unknown[] | null;
  publications?: unknown[] | null;
  events?: unknown[] | null;
}

const CONTENT_NOUNS = [
  ['datasets', 'dataset'],
  ['useCases', 'use case'],
  ['publications', 'publication'],
  ['events', 'event'],
] as const;

export function isCollaborativeContentComplete(item: CollaborativeContent) {
  return CONTENT_NOUNS.some(([field]) => (item[field]?.length ?? 0) > 0);
}

/** "1 dataset, 2 publications and 1 event connected." Empty kinds are left out. */
export function connectedContentText(item: CollaborativeContent) {
  const counts = CONTENT_NOUNS.flatMap(([field, noun]) => {
    const count = item[field]?.length ?? 0;
    return count > 0 ? [`${count} ${noun}${count === 1 ? '' : 's'}`] : [];
  });
  const last = counts.pop();
  if (!last) {
    return 'Add at least one dataset, use case, publication or event to continue.';
  }
  return `${counts.length > 0 ? `${counts.join(', ')} and ` : ''}${last} connected.`;
}

export function firstIncompleteCollaborativeEditStep(
  item: CollaborativeContent & {
    title?: string | null;
    summary?: string | null;
  }
): CollaborativeEditStep {
  if (!isCollaborativeAboutComplete(item)) return 'about';
  if (!isCollaborativeContentComplete(item)) return 'content';
  return 'publish';
}

function messageOf(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('message' in value)) {
    return undefined;
  }
  return typeof value.message === 'string' && value.message.trim()
    ? value.message
    : undefined;
}

/** The server's own words. A GraphQL client error adds the whole request to them. */
function serverMessage(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return undefined;
  }
  const { response } = error;
  if (
    typeof response !== 'object' ||
    response === null ||
    !('errors' in response) ||
    !Array.isArray(response.errors)
  ) {
    return undefined;
  }
  return messageOf(response.errors[0]);
}

export function errorMessage(error: unknown, fallback: string) {
  const fromServer = serverMessage(error);
  if (fromServer) return fromServer;
  // With a response but no words from the server (a gateway page), the
  // client's own message is the whole request and response as JSON.
  const answered =
    typeof error === 'object' && error !== null && 'response' in error;
  return (answered ? null : messageOf(error)) ?? fallback;
}
