'use client';

import { useState } from 'react';
import { fetchData } from '@/fetch';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button, Icon, Spinner, Text, TextField } from 'opub-ui';
import { useDebounceValue } from 'usehooks-ts';

import { Icons } from '@/components/icons';
import {
  KIND_NAMES,
  nextSearchPage,
  readSearchPage,
  searchParams,
  searchView,
  type KindSearch,
  type ResourceFilter,
  type ResourceRow,
} from './resource-rows';
import { ResourceText, ResourceTile } from './ResourceTile';
import type { ResourceKind } from './types';

const FILTERS: Array<{ value: ResourceFilter; label: string }> = [
  { value: 'all', label: 'All' },
  ...(['publication', 'event', 'dataset', 'usecase'] as const).map((kind) => ({
    value: kind,
    label: KIND_NAMES[kind].many,
  })),
];

type KindQuery = KindSearch & { loadMore: () => void; retry: () => void };

function useKindSearch(kind: ResourceKind, term: string): KindQuery {
  const query = useInfiniteQuery(
    ['collaborative_resource_search', kind, term],
    async ({ pageParam = 1 }) =>
      readSearchPage(
        kind,
        await fetchData(kind, searchParams(term, pageParam))
      ),
    {
      enabled: term !== '',
      // Items are created and removed on this page, so old answers go wrong.
      cacheTime: 0,
      getNextPageParam: (_last, pages) => nextSearchPage(pages),
    }
  );
  return {
    kind,
    rows: query.data?.pages.flatMap((page) => page.rows) ?? [],
    isLoading: query.isLoading || query.isFetching,
    isError: query.isError,
    hasMore: Boolean(query.hasNextPage),
    loadMore: () => void query.fetchNextPage(),
    retry: () => void query.refetch(),
  };
}

interface ResourceSearchProps {
  connectedKeys: ReadonlySet<string>;
  /** Row being connected or removed. */
  busyKey: string | null;
  autoFocus: boolean;
  onConnect: (row: ResourceRow) => void;
}

/**
 * The search box, its filters and the matching items. The parent gives it a new
 * `key` to clear it.
 */
export function ResourceSearch({
  connectedKeys,
  busyKey,
  autoFocus,
  onConnect,
}: ResourceSearchProps): React.ReactElement {
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<ResourceFilter>('all');
  const typed = text.trim();
  const [term] = useDebounceValue(typed, 300);

  const searches = [
    useKindSearch('dataset', term),
    useKindSearch('usecase', term),
    useKindSearch('publication', term),
    useKindSearch('event', term),
  ];
  const view = searchView(searches, filter, connectedKeys);
  // Until the typed text has been searched, the results belong to older text.
  const isSettling = typed !== term;
  const isLoading = isSettling || view.isLoading;
  const active = searches.filter(
    (search) => filter === 'all' || search.kind === filter
  );

  return (
    <div className="flex flex-col gap-3">
      <TextField
        name="resource-search"
        label="Search resources by name"
        labelHidden
        placeholder="Search resources by name..."
        autoComplete="off"
        autoFocus={autoFocus}
        prefix={<Icon source={Icons.search} size={16} color="subdued" />}
        value={text}
        onChange={setText}
      />
      {typed ? (
        <>
          <div
            role="group"
            aria-label="Show results for"
            className="flex flex-wrap gap-2"
          >
            {FILTERS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className={`cursor-pointer rounded-full border-1 border-solid px-4 py-[6px] text-100 font-medium leading-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaryBlue ${
                  filter === value
                    ? 'border-primaryBlue bg-primaryBlue text-white'
                    : 'border-baseGraySlateSolid6 bg-white text-textDefault hover:border-primaryBlue'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            aria-busy={isLoading}
            className="max-h-[360px] overflow-y-auto rounded-3 border-1 border-solid border-baseGraySlateSolid6 bg-white"
          >
            {isSettling || view.rows.length === 0 ? null : (
              <ul
                aria-label="Matching resources"
                className="m-0 flex list-none flex-col p-0"
              >
                {view.rows.map((row) => (
                  <li
                    key={row.key}
                    className="border-0 last:border-b-0 border-b-1 border-solid border-baseGraySlateSolid6"
                  >
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => onConnect(row)}
                      className="border-none flex w-full cursor-pointer items-center gap-3 bg-transparent p-3 hover:bg-baseGraySlateSolid2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primaryBlue disabled:cursor-default"
                    >
                      <ResourceTile kind={row.kind} />
                      <ResourceText title={row.title} detail={row.subtitle} />
                      {busyKey === row.key ? <Spinner size={20} /> : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div role="status">
              {isLoading ? (
                <span className="flex justify-center p-3">
                  <Spinner size={20} />
                  <span className="sr-only">Searching</span>
                </span>
              ) : view.noMatch ? (
                <Text as="p" variant="bodySm" color="subdued" className="p-4">
                  No matches found.
                </Text>
              ) : null}
            </div>

            {isSettling
              ? null
              : view.failed.map((kind) => (
                  <div
                    key={kind}
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2"
                  >
                    <Text as="p" variant="bodySm" color="critical">
                      {KIND_NAMES[kind].many} could not be searched.
                    </Text>
                    <Button
                      kind="tertiary"
                      onClick={() =>
                        searches.find((search) => search.kind === kind)?.retry()
                      }
                    >
                      Try again
                    </Button>
                  </div>
                ))}

            {!isSettling && view.canLoadMore ? (
              <div className="flex justify-center p-2">
                <Button
                  kind="tertiary"
                  onClick={() =>
                    active
                      .filter((search) => search.hasMore)
                      .forEach((search) => search.loadMore())
                  }
                >
                  Load more
                </Button>
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
