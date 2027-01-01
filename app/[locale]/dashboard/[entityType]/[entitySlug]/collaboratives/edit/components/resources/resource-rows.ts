/**
 * Turns search results and connected items of all four kinds into one row shape
 * for the Resources card, and decides what the search list shows.
 */
import {
  reviewBadge,
  type ListingReview,
  type ReviewItemType,
} from '../../../../provider-flow/review/review-state.ts';
import type { ResourceKind } from './types.ts';

export type ResourceFilter = ResourceKind | 'all';

export interface ResourceRow {
  /** Kind and id together: a use case id is a small number, so ids can clash. */
  key: string;
  kind: ResourceKind;
  id: string;
  title: string;
  /** "Dataset · Health · Goa" */
  subtitle: string;
  urlSlug?: string | null;
  /** Shown for an item that is not published. */
  badge?: 'Draft' | 'Archived' | 'In review' | 'Changes requested';
  /** The badge's colour, when it is not the usual warning. */
  badgeStatus?: 'info' | 'attention';
}

export interface ResourceGroup {
  kind: ResourceKind;
  rows: ResourceRow[];
}

/** The order the groups and the mixed results are shown in. */
export const RESOURCE_KINDS = [
  'dataset',
  'usecase',
  'publication',
  'event',
] as const satisfies readonly ResourceKind[];

export const KIND_NAMES: Record<
  ResourceKind,
  { one: string; many: string; elementId: string }
> = {
  dataset: { one: 'Dataset', many: 'Datasets', elementId: 'datasets' },
  usecase: { one: 'Use Case', many: 'Use Cases', elementId: 'use-cases' },
  publication: {
    one: 'Publication',
    many: 'Publications',
    elementId: 'publications',
  },
  event: { one: 'Event', many: 'Events', elementId: 'events' },
};

export const REVIEW_ITEM_TYPES: Record<ResourceKind, ReviewItemType> = {
  dataset: 'DATASET',
  usecase: 'USE_CASE',
  publication: 'PUBLICATION',
  event: 'EVENT',
};

export const SEARCH_PAGE_SIZE = 20;
/** How many of each kind the "All" filter lists. */
export const ALL_FILTER_LIMIT = 3;

type Label = string | { name?: string | null } | null;

/** The fields read from an item. GraphQL and the search API name them alike. */
export interface ResourceItem {
  id: string | number;
  title?: string | null;
  /** Events have a name and a location in place of a title and geographies. */
  name?: string | null;
  location?: string | null;
  sectors?: Label[] | null;
  geographies?: Label[] | null;
  status?: string | null;
  urlSlug?: string | null;
}

function firstLabel(items?: Label[] | null): string | undefined {
  const first = items?.[0];
  return (typeof first === 'string' ? first : first?.name) || undefined;
}

function badgeFor(status?: string | null): ResourceRow['badge'] {
  if (status === 'DRAFT') return 'Draft';
  if (status === 'ARCHIVED') return 'Archived';
  return undefined;
}

export function resourceKey(kind: ResourceKind, id: string | number): string {
  return `${kind}-${id}`;
}

export function toResourceRow(
  kind: ResourceKind,
  item: ResourceItem
): ResourceRow {
  const { one } = KIND_NAMES[kind];
  return {
    key: resourceKey(kind, item.id),
    kind,
    id: String(item.id),
    title: (item.title ?? item.name)?.trim() || `Untitled ${one.toLowerCase()}`,
    subtitle: [
      one,
      firstLabel(item.sectors),
      firstLabel(item.geographies) ?? item.location,
    ]
      .filter(Boolean)
      .join(' · '),
    urlSlug: item.urlSlug,
    badge: badgeFor(item.status),
  };
}

/** Connected items in display order. A kind with nothing connected is left out. */
export function connectedGroups(collaborative: {
  datasets?: ResourceItem[] | null;
  useCases?: ResourceItem[] | null;
  publications?: ResourceItem[] | null;
  events?: ResourceItem[] | null;
}): ResourceGroup[] {
  const items: Record<ResourceKind, ResourceItem[] | null | undefined> = {
    dataset: collaborative.datasets,
    usecase: collaborative.useCases,
    publication: collaborative.publications,
    event: collaborative.events,
  };
  return RESOURCE_KINDS.map((kind) => ({
    kind,
    rows: (items[kind] ?? []).map((item) => toResourceRow(kind, item)),
  })).filter((group) => group.rows.length > 0);
}

/** A draft that is waiting for an admin, or came back from one, says so. */
export function withReviewBadges(
  groups: ResourceGroup[],
  stateOf: (itemType: ReviewItemType, id: string) => ListingReview | undefined
): ResourceGroup[] {
  return groups.map(({ kind, rows }) => ({
    kind,
    rows: rows.map((row) => {
      if (row.badge !== 'Draft') return row;
      const badge = reviewBadge(stateOf(REVIEW_ITEM_TYPES[kind], row.id));
      return badge
        ? {
            ...row,
            badge: badge.label as ResourceRow['badge'],
            badgeStatus: badge.status as ResourceRow['badgeStatus'],
          }
        : row;
    }),
  }));
}

/**
 * The provider screen for an item that is not published, below
 * `/dashboard/<type>/<slug>/`.
 */
export function editorPath(row: ResourceRow): string | null {
  if (!row.badge) return null;
  if (row.kind === 'dataset') return `dataset/${row.id}/edit`;
  if (row.kind === 'usecase') return `usecases/edit/${row.id}`;
  if (row.kind === 'publication') return `publications/edit/${row.id}/publish`;
  return `events/edit/${row.id}/preview`;
}

export function searchParams(term: string, page: number): string {
  return `?${new URLSearchParams({
    query: term,
    size: String(SEARCH_PAGE_SIZE),
    page: String(page),
    // "All" lists three of each kind, so an exact name has to rank first.
    sort: 'relevance',
  })}`;
}

export interface SearchPage {
  rows: ResourceRow[];
  /** Results the server sent, before unusable ones were dropped. */
  received: number;
  total: number;
}

function isResourceItem(value: unknown): value is ResourceItem {
  if (typeof value !== 'object' || value === null || !('id' in value)) {
    return false;
  }
  return typeof value.id === 'string' || typeof value.id === 'number';
}

/** Reads one page of the search API. Throws when the answer is not a result page. */
export function readSearchPage(kind: ResourceKind, body: unknown): SearchPage {
  if (
    typeof body !== 'object' ||
    body === null ||
    !('results' in body) ||
    !Array.isArray(body.results)
  ) {
    throw new Error('The search answer could not be read.');
  }
  return {
    rows: body.results
      .filter(isResourceItem)
      .map((item) => toResourceRow(kind, item)),
    received: body.results.length,
    total: 'total' in body ? Number(body.total) || 0 : 0,
  };
}

/** The next page number, or undefined when everything has been loaded. */
export function nextSearchPage(pages: SearchPage[]): number | undefined {
  const last = pages.at(-1);
  if (!last || last.received < SEARCH_PAGE_SIZE) return undefined;
  const received = pages.reduce((count, page) => count + page.received, 0);
  return received < last.total ? pages.length + 1 : undefined;
}

export interface KindSearch {
  kind: ResourceKind;
  rows: ResourceRow[];
  isLoading: boolean;
  isError: boolean;
  hasMore: boolean;
}

export interface SearchView {
  rows: ResourceRow[];
  isLoading: boolean;
  /** Kinds whose search failed. The other kinds are still listed. */
  failed: ResourceKind[];
  canLoadMore: boolean;
  noMatch: boolean;
}

/** What the result list shows for a filter, without the connected items. */
export function searchView(
  searches: KindSearch[],
  filter: ResourceFilter,
  connectedKeys: ReadonlySet<string>
): SearchView {
  const active = searches.filter(
    (search) => filter === 'all' || search.kind === filter
  );
  const rows = active.flatMap((search) => {
    const open = search.rows.filter((row) => !connectedKeys.has(row.key));
    return filter === 'all' ? open.slice(0, ALL_FILTER_LIMIT) : open;
  });
  const isLoading = active.some((search) => search.isLoading);
  const failed = active
    .filter((search) => search.isError)
    .map((search) => search.kind);
  // "All" is a preview, so it only pages on when every match so far is connected.
  const canLoadMore =
    !isLoading &&
    active.some((search) => search.hasMore) &&
    (filter !== 'all' || rows.length === 0);
  return {
    rows,
    isLoading,
    failed,
    canLoadMore,
    noMatch:
      rows.length === 0 &&
      !isLoading &&
      !canLoadMore &&
      failed.length < active.length,
  };
}
