import { useSyncExternalStore } from 'react';

const neverChanges = () => () => {};

/**
 * True inside the Collaborative's "Add resource" drawer, which shows the editor
 * pages in a frame of the same site. The layouts then leave out the site chrome.
 */
export function useEmbedded(): boolean {
  return useSyncExternalStore(
    neverChanges,
    () => window.self !== window.top,
    () => false
  );
}

/** An item's editor. Anywhere else means the person has left it. */
export function isFlowPath(pathname: string): boolean {
  return /\/(events\/edit|usecases\/edit|publications\/(edit|new)|dataset\/[^/]+\/edit)\//.test(
    pathname
  );
}

/** The publication an editor address names, once it has been saved. */
export function publicationIdIn(pathname: string): string | null {
  return /\/publications\/edit\/([^/]+)\//.exec(pathname)?.[1] ?? null;
}
