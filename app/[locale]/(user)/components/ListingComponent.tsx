'use client';

import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import GraphqlPagination from '@/app/[locale]/dashboard/components/GraphqlPagination/graphqlPagination';
import { fetchData } from '@/fetch';
import { useMounted } from '@/hooks/use-mounted';
import { useTourTrigger } from '@/hooks/use-tour-trigger';
import {
  Button,
  Card,
  Icon,
  Pill,
  SearchInput,
  Select,
  Text,
  Tray,
} from 'opub-ui';

import { publicHref } from '@/lib/public-link';
import { cn, formatDate, mediaUrl } from '@/lib/utils';
import BreadCrumbs from '@/components/BreadCrumbs';
import { Icons } from '@/components/icons';
import {
  DatasetListingSkeleton,
  Loading,
  UseCaseListingSkeleton,
} from '@/components/loading';
import Filter from '../datasets/components/FIlter/Filter';
import { filterValueLabel } from '../datasets/components/FIlter/filter-labels';
import Styles from '../datasets/dataset.module.scss';
import { stripMarkdown } from '../search/components/UnifiedListingComponent';

// Interfaces
interface Bucket {
  key: string;
  doc_count: number;
}

interface Aggregation {
  buckets?: Bucket[];
  [key: string]: unknown;
}

interface Aggregations {
  [key: string]: Aggregation;
}

interface ListingPublisher {
  profile_picture?: string;
  logo?: string;
  name?: string;
}

interface ListingSdg {
  code: string;
  name: string;
}

interface ListingResult {
  id: string | number;
  url_slug?: string | null;
  title: string;
  description?: string;
  modified: string;
  download_count?: number;
  geographies?: string[];
  sdgs?: ListingSdg[];
  has_charts?: boolean;
  sectors?: string[];
  tags?: string[];
  formats?: string[];
  logo?: string;
  is_individual_dataset?: boolean;
  user?: ListingPublisher;
  organization?: ListingPublisher;
}

interface CardMetadataItem {
  icon: (typeof Icons)[keyof typeof Icons];
  stroke?: number;
  label: string;
  value: string | number;
  tooltip?: string;
}

type CardMetadataTuple =
  | []
  | [CardMetadataItem]
  | [CardMetadataItem, CardMetadataItem]
  | [CardMetadataItem, CardMetadataItem, CardMetadataItem];

interface FooterChip {
  icon: string;
  label: string;
  tooltip?: string;
}

interface FilterOptions {
  [key: string]: string[];
}

interface QueryParams {
  pageSize: number;
  currentPage: number;
  filters: FilterOptions;
  query?: string;
  sort?: string;
  order?: string;
}

type Action =
  | { type: 'SET_PAGE_SIZE'; payload: number }
  | { type: 'SET_CURRENT_PAGE'; payload: number }
  | { type: 'SET_FILTERS'; payload: { category: string; values: string[] } }
  | { type: 'REMOVE_FILTER'; payload: { category: string; value: string } }
  | { type: 'SET_QUERY'; payload: string }
  | { type: 'SET_SORT'; payload: string }
  | { type: 'SET_ORDER'; payload: string }
  | { type: 'INITIALIZE'; payload: QueryParams };

// Initial State
const initialState: QueryParams = {
  pageSize: 9,
  currentPage: 1,
  filters: {},
  query: '',
  sort: 'recent',
  order: 'desc',
};

// Query Reducer
const queryReducer = (state: QueryParams, action: Action): QueryParams => {
  switch (action.type) {
    case 'SET_PAGE_SIZE':
      return { ...state, pageSize: action.payload, currentPage: 1 };
    case 'SET_CURRENT_PAGE':
      return { ...state, currentPage: action.payload };
    case 'SET_FILTERS':
      return {
        ...state,
        filters: {
          ...state.filters,
          [action.payload.category]: action.payload.values,
        },
        currentPage: 1,
      };
    case 'REMOVE_FILTER': {
      const newFilters = { ...state.filters };
      newFilters[action.payload.category] = newFilters[
        action.payload.category
      ].filter((v) => v !== action.payload.value);
      return { ...state, filters: newFilters, currentPage: 1 };
    }
    case 'SET_QUERY':
      return { ...state, query: action.payload, currentPage: 1 };
    case 'SET_SORT':
      return { ...state, sort: action.payload };
    case 'SET_ORDER':
      return { ...state, order: action.payload };
    case 'INITIALIZE':
      return { ...state, ...action.payload };
    default:
      return state;
  }
};

// URL Params Hook
const useUrlParams = (
  queryParams: QueryParams,
  setQueryParams: React.Dispatch<Action>,
  setVariables: (vars: string) => void,
  lockedFilters: Record<string, string[]>
) => {
  const router = useRouter();

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const sizeParam = urlParams.get('size');
    const pageParam = urlParams.get('page');
    const filters: FilterOptions = {};

    urlParams.forEach((value, key) => {
      if (!['size', 'page', 'query', 'sort', 'order'].includes(key)) {
        filters[key] = value.split(',');
      }
    });

    // Merge locked filters with URL filters
    Object.entries(lockedFilters).forEach(([category, values]) => {
      if (values.length > 0) {
        filters[category] = Array.from(
          new Set([...(filters[category] || []), ...values])
        );
      }
    });

    const initialParams: QueryParams = {
      pageSize: sizeParam ? Number(sizeParam) : 9,
      currentPage: pageParam ? Number(pageParam) : 1,
      filters,
      query: urlParams.get('query') || '',
      sort: urlParams.get('sort') || initialState.sort,
      order: urlParams.get('order') || initialState.order,
    };

    setQueryParams({ type: 'INITIALIZE', payload: initialParams });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const filtersString = Object.entries(queryParams.filters)
      .filter(([, values]) => values.length > 0)
      .map(([key, values]) => `${key}=${values.join(',')}`)
      .join('&');

    const searchParam = queryParams.query
      ? `&query=${encodeURIComponent(queryParams.query)}`
      : '';
    const sortParam = queryParams.sort
      ? `&sort=${encodeURIComponent(queryParams.sort)}`
      : '';
    const orderParam = queryParams.order
      ? `&order=${encodeURIComponent(queryParams.order)}`
      : '';
    const variablesString = `?${filtersString}&size=${queryParams.pageSize}&page=${queryParams.currentPage}${searchParam}${sortParam}${orderParam}`;
    setVariables(variablesString);

    const currentUrl = new URL(window.location.href);
    currentUrl.searchParams.set('size', queryParams.pageSize.toString());
    currentUrl.searchParams.set('page', queryParams.currentPage.toString());

    Object.entries(queryParams.filters).forEach(([key, values]) => {
      if (values.length > 0) {
        currentUrl.searchParams.set(key, values.join(','));
      } else {
        currentUrl.searchParams.delete(key);
      }
    });

    if (queryParams.query) {
      currentUrl.searchParams.set('query', queryParams.query);
    } else {
      currentUrl.searchParams.delete('query');
    }
    if (queryParams.sort) {
      currentUrl.searchParams.set('sort', queryParams.sort);
    } else {
      currentUrl.searchParams.delete('sort');
    }
    if (queryParams.order) {
      currentUrl.searchParams.set('order', queryParams.order);
    } else {
      currentUrl.searchParams.delete('order');
    }
    router.replace(currentUrl.toString());
  }, [queryParams, setVariables, router]);
};

// Listing Component Props
interface ListingProps {
  type: string;
  breadcrumbData?: { href: string; label: string }[];
  headerComponent?: React.ReactNode;
  categoryName?: string;
  categoryDescription?: string;
  categoryImage?: string;
  placeholder: string;
  redirectionURL: string;
  lockedFilters?: Record<string, string[]>;
}

const ListingComponent: React.FC<ListingProps> = ({
  type,
  breadcrumbData,
  headerComponent,
  categoryName,
  categoryDescription,
  categoryImage,
  placeholder,
  redirectionURL,
  lockedFilters = {},
}) => {
  useTourTrigger(true, 1500);

  const [facets, setFacets] = useState<{
    results: ListingResult[];
    total: number;
    aggregations: Aggregations;
  } | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [variables, setVariables] = useState('');
  const [open, setOpen] = useState(false);
  const [queryParams, setQueryParams] = useReducer(queryReducer, initialState);
  const [view] = useState<'collapsed' | 'expanded'>('collapsed');

  const count = facets?.total ?? 0;
  const datasetDetails = Array.isArray(facets?.results) ? facets.results : [];

  const lockedFiltersKey = JSON.stringify(lockedFilters);
  const stableLockedFilters = useMemo(
    () => JSON.parse(lockedFiltersKey) as typeof lockedFilters,
    [lockedFiltersKey]
  );

  useUrlParams(queryParams, setQueryParams, setVariables, stableLockedFilters);
  const latestFetchId = useRef(0);

  useEffect(() => {
    if (variables) {
      const currentFetchId = ++latestFetchId.current;

      fetchData(type, variables)
        .then((res) => {
          // Only set if this is the latest call
          if (currentFetchId === latestFetchId.current) {
            if (
              res &&
              typeof res === 'object' &&
              Array.isArray((res as { results?: unknown }).results)
            ) {
              setFacets(res);
              setFetchError(null);
            } else {
              setFacets(null);
              setFetchError('Search returned an unexpected response.');
            }
          }
        })
        .catch((err) => {
          console.error(err);
          if (currentFetchId === latestFetchId.current) {
            setFacets(null);
            setFetchError(
              err instanceof Error
                ? err.message
                : 'Failed to load results. Please try again.'
            );
          }
        });
    }
  }, [variables, type]);

  const hasMounted = useMounted();
  if (!hasMounted) {
    if (type === 'usecase') {
      return <UseCaseListingSkeleton cardCount={queryParams.pageSize} />;
    }
    return <DatasetListingSkeleton cardCount={queryParams.pageSize} />;
  }

  const handlePageChange = (newPage: number) => {
    setQueryParams({ type: 'SET_CURRENT_PAGE', payload: newPage });
  };

  const handlePageSizeChange = (newSize: number) => {
    setQueryParams({ type: 'SET_PAGE_SIZE', payload: newSize });
  };

  const handleFilterChange = (category: string, values: string[]) => {
    setQueryParams({ type: 'SET_FILTERS', payload: { category, values } });
  };

  const handleRemoveFilter = (category: string, value: string) => {
    setQueryParams({ type: 'REMOVE_FILTER', payload: { category, value } });
  };

  const handleSearch = (searchTerm: string) => {
    setQueryParams({ type: 'SET_QUERY', payload: searchTerm });
  };

  const handleSortChange = (sortOption: string) => {
    setQueryParams({ type: 'SET_SORT', payload: sortOption });
  };

  const handleOrderChange = (sortOrder: string) => {
    setQueryParams({ type: 'SET_ORDER', payload: sortOrder });
  };

  const aggregations: Aggregations = facets?.aggregations || {};

  const filterOptions = Object.entries(aggregations).reduce(
    (acc: Record<string, { label: string; value: string }[]>, [key, value]) => {
      // Check if value exists and has buckets array (Elasticsearch format)
      if (value && value.buckets && Array.isArray(value.buckets)) {
        acc[key] = value.buckets.map((bucket) => ({
          label: bucket.key,
          value: bucket.key,
        }));
      }
      // Handle key-value object format (current backend format)
      else if (value && typeof value === 'object' && !Array.isArray(value)) {
        acc[key] = Object.entries(value).map(([label]) => ({
          label: label,
          value: label,
        }));
      }
      return acc;
    },
    {}
  );

  return (
    <div className="bg-basePureWhite">
      {breadcrumbData && <BreadCrumbs data={breadcrumbData} />}
      <div className="container">
        {/* Optional Category Header */}
        {(categoryName || categoryDescription || categoryImage) && (
          <div className="flex  flex-wrap items-center justify-center gap-6 py-6 lg:flex-nowrap lg:items-start lg:gap-10 lg:pb-10 lg:pt-14">
            {categoryImage && (
              <div className="flex flex-col items-center justify-center rounded-6 border-4 border-solid border-greyExtralight p-2">
                <Image
                  src={`/Sectors/${categoryName}.svg`}
                  width={164}
                  height={164}
                  alt={`${categoryName} Logo`}
                />
              </div>
            )}
            <div className="flex-start flex flex-col gap-6 p-2">
              {categoryName && (
                <Text
                  variant="heading2xl"
                  className="text-primaryBlue"
                  fontWeight="bold"
                >
                  {categoryName}
                </Text>
              )}

              <Text
                variant="headingLg"
                fontWeight="regular"
                className=" leading-3 "
              >
                {categoryDescription
                  ? categoryDescription
                  : 'No Description Provided'}
              </Text>
            </div>
          </div>
        )}

        {/* Optional Header Component */}
        {headerComponent}

        <div className="mt-5 lg:mt-10">
          <div className="row mb-16 flex gap-5 ">
            <div
              className="hidden min-w-64 max-w-64 lg:block"
              data-tour="filters"
            >
              <Filter
                options={filterOptions}
                setSelectedOptions={handleFilterChange}
                selectedOptions={queryParams.filters}
                lockedFilters={stableLockedFilters}
              />
            </div>

            <div className="flex w-full flex-col gap-4 px-2">
              <div className="flex flex-wrap items-center justify-between gap-5 rounded-2 py-2 lg:flex-nowrap">
                <div className="w-full md:block" data-tour="search">
                  <SearchInput
                    key={queryParams.query}
                    label="Search"
                    name="Search"
                    className={cn(Styles.Search)}
                    placeholder={placeholder}
                    defaultValue={queryParams.query}
                    onSubmit={(value) => handleSearch(value)}
                    onClear={(value) => handleSearch(value)}
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-2 lg:flex-nowrap lg:justify-normal lg:gap-5">
                  {/* <div className="hidden items-center gap-2 lg:flex">
                    <ButtonGroup noWrap spacing="tight">
                      <Button
                        kind={'tertiary'}
                        className="h-fit w-fit"
                        onClick={() => setView('collapsed')}
                      >
                        <Icon
                          source={Icons.grid}
                          color={view === 'collapsed' ? 'highlight' : 'default'}
                        />
                      </Button>
                      <Button
                        onClick={() => setView('expanded')}
                        kind={'tertiary'}
                        className="h-fit w-fit"
                      >
                        <Icon
                          source={Icons.list}
                          color={view === 'expanded' ? 'highlight' : 'default'}
                        />
                      </Button>
                    </ButtonGroup>
                  </div> */}
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={() =>
                        handleOrderChange(
                          queryParams.order === 'desc' ? 'asc' : 'desc'
                        )
                      }
                      kind="tertiary"
                      className="h-fit w-fit"
                      aria-label={`Sort ${queryParams.order === 'asc' ? 'descending' : 'ascending'}`}
                    >
                      <Icon
                        source={
                          queryParams.order === 'desc'
                            ? Icons.sortDescending
                            : Icons.sortAscending
                        }
                      />
                    </Button>
                  </div>
                  <div className="flex items-center gap-2" data-tour="sort">
                    <Select
                      label="Sort"
                      labelHidden
                      name="select"
                      onChange={handleSortChange}
                      options={[
                        { label: 'Recent', value: 'recent' },
                        { label: 'Alphabetical', value: 'alphabetical' },
                      ]}
                    />
                  </div>

                  <Tray
                    size="narrow"
                    open={open}
                    onOpenChange={setOpen}
                    trigger={
                      <Button
                        kind="secondary"
                        className="lg:hidden"
                        onClick={() => setOpen(true)}
                      >
                        Filter
                      </Button>
                    }
                  >
                    <Filter
                      setOpen={setOpen}
                      options={filterOptions}
                      setSelectedOptions={handleFilterChange}
                      selectedOptions={queryParams.filters}
                      lockedFilters={stableLockedFilters}
                    />
                  </Tray>
                </div>
              </div>
              {Object.entries(queryParams.filters).some(
                ([key, value]) =>
                  key !== 'sort' && Array.isArray(value) && value.length > 0
              ) && (
                <div className="flex gap-2">
                  {Object.entries(queryParams.filters).map(
                    ([category, values]) =>
                      values
                        .filter(() => category !== 'sort')
                        .map((value) => {
                          const isLocked =
                            stableLockedFilters[category]?.includes(value);
                          return (
                            <Pill
                              key={`${category}-${value}`}
                              onRemove={
                                isLocked
                                  ? undefined
                                  : () => handleRemoveFilter(category, value)
                              }
                            >
                              {filterValueLabel(category, value)}
                            </Pill>
                          );
                        })
                  )}
                </div>
              )}

              {fetchError ? (
                <div className="flex min-h-[320px] items-center justify-center">
                  <Text variant="heading2xl">
                    Unable to load results. Please try again later.
                  </Text>
                </div>
              ) : facets === null ? (
                <Loading />
              ) : datasetDetails.length > 0 ? (
                <GraphqlPagination
                  totalRows={count}
                  pageSize={queryParams.pageSize}
                  currentPage={queryParams.currentPage}
                  onPageChange={handlePageChange}
                  onPageSizeChange={handlePageSizeChange}
                  view={view}
                >
                  {datasetDetails.map((item, index) => {
                    // Publication results carry no is_individual flag: no organisation means a person published it.
                    const isIndividual =
                      item.is_individual_dataset ||
                      (type === 'publication' && !item.organization);
                    const image = isIndividual
                      ? item?.user?.profile_picture
                        ? mediaUrl(item.user.profile_picture)
                        : '/profile.png'
                      : item?.organization?.logo
                        ? mediaUrl(item.organization.logo)
                        : '/org.png';

                    const geographies =
                      item.geographies && item.geographies.length > 0
                        ? item.geographies
                        : null;

                    const sdgs =
                      item.sdgs && item.sdgs.length > 0 ? item.sdgs : null;

                    const MetadataContent: CardMetadataItem[] = [
                      {
                        icon: Icons.calendarEvent,
                        label: 'Date',
                        value: formatDate(item.modified) || '',
                        tooltip: 'Date',
                        stroke: 1.2,
                      },
                    ];

                    if ((item.download_count ?? 0) > 0) {
                      MetadataContent.push({
                        icon: Icons.fileDownload,
                        label: 'Download',
                        value: item.download_count || 0,
                        tooltip: 'Download',
                        stroke: 1.2,
                      });
                    }

                    if (geographies && geographies.length > 0) {
                      // Format geographies hierarchically for display
                      const geoDisplay = geographies.join(', ');

                      MetadataContent.push({
                        icon: Icons.worldPin,
                        label: 'Geography',
                        value: geoDisplay,
                        tooltip: geoDisplay,
                        stroke: 1.2,
                      });
                    }

                    if (sdgs && sdgs.length > 0) {
                      // Format SDGs for display
                      const sdgDisplay = sdgs
                        .map((sdg) => `${sdg.code} - ${sdg.name}`)
                        .join(', ');

                      MetadataContent.push({
                        icon: Icons['target' as keyof typeof Icons],
                        label: 'SDG Goals',
                        value: sdgDisplay,
                        tooltip: sdgDisplay,
                        stroke: 1.2,
                      });
                    }

                    if (item.has_charts && view === 'expanded') {
                      MetadataContent.push({
                        icon: Icons.chart,
                        label: '',
                        value: 'With Charts',
                        tooltip: 'Charts',
                        stroke: 1.2,
                      });
                    }

                    const sector = item.sectors?.[0];
                    const publisherName = isIndividual
                      ? item.user?.name
                      : item.organization?.name;

                    const LeftFooterChips: FooterChip[] = [
                      ...(sector
                        ? [
                            {
                              icon: `/Sectors/${sector}.svg`,
                              label: 'Sectors',
                              tooltip: sector,
                            },
                          ]
                        : []),
                      ...(item.has_charts && view !== 'expanded'
                        ? [
                            {
                              icon: `/chart-bar.svg`,
                              label: 'Charts',
                              tooltip: 'Charts',
                            },
                          ]
                        : []),
                    ];

                    const RightFooterChips: FooterChip[] = [
                      {
                        icon: image,
                        label: 'Published by',
                        tooltip: publisherName || undefined,
                      },
                    ];

                    const commonProps = {
                      title: item.title,
                      description: stripMarkdown(item.description || ''),
                      metadataContent: MetadataContent as CardMetadataTuple,
                      tag: item.tags,
                      formats: item.formats,
                      leftFooterChips: LeftFooterChips,
                      rightFooterChips: RightFooterChips,
                      imageUrl: '',
                    };

                    if (item.logo) {
                      commonProps.imageUrl = mediaUrl(item.logo);
                    }

                    return (
                      <Card
                        {...commonProps}
                        key={item.id}
                        variation={
                          view === 'expanded' ? 'expanded' : 'collapsed'
                        }
                        iconColor="warning"
                        href={publicHref(
                          type === 'publication'
                            ? 'publications'
                            : redirectionURL === '/usecases' ||
                                type === 'usecase'
                              ? 'usecases'
                              : 'datasets',
                          item.url_slug,
                          item.id
                        )}
                        data-tour={
                          index === 0 && type === 'dataset'
                            ? 'dataset-card'
                            : index === 0 && type === 'usecase'
                              ? 'usecase-card'
                              : undefined
                        }
                        // {...(type === 'usecase' && {
                        //   type: [
                        //     {
                        //       label: 'Use Case',
                        //       fillColor: '#fff',
                        //       borderColor: '#000',
                        //     },
                        //   ],
                        // })}
                        {...(type === 'dataset' && {
                          withViewButton: false,
                        })}
                      />
                    );
                  })}
                </GraphqlPagination>
              ) : (
                <div className="flex h-screen items-center justify-center">
                  <Text variant="heading2xl">
                    {type === 'publication'
                      ? 'No publications found'
                      : 'No datasets found'}
                  </Text>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ListingComponent;
