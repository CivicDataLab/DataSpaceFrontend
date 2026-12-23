'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { graphql } from '@/gql';
import { useTourTrigger } from '@/hooks/use-tour-trigger';
import { useQuery } from '@tanstack/react-query';
import { SearchInput, Spinner, Text } from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { cn } from '@/lib/utils';
import Styles from '../page.module.scss';

const statsInfo = graphql(`
  query StatsList {
    stats {
      totalUsers
      totalPublishedDatasets
      totalPublishers
      totalPublishedUsecases
      totalOrganizations
    }
  }
`);

export const Content = () => {
  const router = useRouter();

  // Enable tour for first-time users
  useTourTrigger(true, 1500);

  const Stats = useQuery([`statsDetails`], () => GraphQL(statsInfo));

  const handleSearch = (value: string) => {
    if (value) {
      router.push(`/search?query=${encodeURIComponent(value)}`);
    }
  };
  const Metrics = [
    {
      label: 'Datasets',
      count: Stats?.data?.stats?.totalPublishedDatasets,
      link: '/datasets',
    },
    {
      label: 'Use Cases',
      count: Stats?.data?.stats?.totalPublishedUsecases,
      link: '/usecases',
    },

    {
      label: 'Publishers',
      count: Stats?.data?.stats?.totalPublishers,
      link: '/publishers',
    },
    {
      label: 'Organizations',
      count: Stats?.data?.stats?.totalOrganizations,
      link: '/publishers',
    },
  ];

  return (
    <div className="container py-10 md:px-8 lg:py-20">
      <div className="flex justify-around gap-8 px-4 md:px-12 lg:px-12">
        <div className="flex flex-col gap-11 lg:w-[60%]">
          <div className="flex flex-col gap-2">
            <Text
              variant="heading3xl"
              as="h1"
              color="onBgDefault"
              className="text-textOnBGDefault1"
            >
              An Open-Source Platform for Collaborative Data-Driven Change
            </Text>
            <Text
              variant="headingLg"
              color="onBgDefault"
              className="text-textOnBGDefault2"
            >
              Share datasets, knowledge resources, and AI use-cases for data
              changemakers.
            </Text>
          </div>
          <div className="w-full" data-tour="search-bar">
            <SearchInput
              className={cn(Styles.Search)}
              onSubmit={handleSearch}
              label="Search"
              placeholder="Search for any data"
              name="search"
              withButton
            />
          </div>
          {Stats.isLoading ? (
            <div className="flex w-fit justify-center rounded-2 bg-surfaceDefault p-4">
              <Spinner />
            </div>
          ) : (
            <div className="grid w-full grid-flow-col grid-cols-2 grid-rows-2 gap-4 md:flex md:flex-wrap md:items-center md:gap-5 lg:flex-nowrap">
              {Metrics.map((item, index) => (
                <Link
                  key={`${item.label}_${index}`}
                  href={item.link}
                  className="w-full rounded-[8px] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-interactive-focused)] md:w-[177px] md:basis-[177px]"
                  data-tour={
                    index === 0
                      ? 'datasets-link'
                      : index === 1
                        ? 'usecases-link'
                        : index === 2
                          ? 'publishers-link'
                          : undefined
                  }
                >
                  <div className="flex h-[100px] flex-col justify-center rounded-[8px] bg-surfaceStats px-2 py-10 text-center md:px-10">
                    <Text variant="heading3xl" className="text-primaryBlue">
                      {item.count}
                    </Text>
                    <Text
                      color="onBgDefault"
                      fontWeight="semibold"
                      className="text-xs whitespace-nowrap uppercase text-textSurfaceStats"
                    >
                      {item.label}
                    </Text>
                  </div>
                </Link>
              ))}
            </div>
          )}

          {/* <div className="flex flex-wrap gap-4">
            {Sectors.map((item, index) => (
              <div key={index}>
                <Tag
                  variation="outlined"
                  textColor="var(--surface-default)"
                  borderColor="var(--orange-secondary-color)"
                >
                  <Link href={`/datasets?sectors=${item}`} target="_blank">
                    <Text fontWeight="semibold" color="onBgDefault">
                      {item}
                    </Text>
                  </Link>
                </Tag>
              </div>
            ))}
          </div> */}
        </div>
        <div className=" hidden lg:block">
          <Image
            src="/hero-image.svg"
            width={354}
            height={275}
            alt="illustration"
          />
        </div>
      </div>
    </div>
  );
};
