'use client';

import { useRouter } from 'next/navigation';
import { graphql } from '@/gql';
import { UseCaseStatus } from '@/gql/generated/graphql';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Card,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  Text,
} from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { publicHref } from '@/lib/public-link';
import { cn, formatDate, mediaUrl } from '@/lib/utils';
import { Icons } from '@/components/icons';
import { UseCaseListingSkeleton } from '@/components/loading';
import { getUseCaseSummaryExcerpt } from '@/app/[locale]/dashboard/[entityType]/[entitySlug]/usecases/edit/content-document';
import Styles from './datasets.module.scss';

const useCasesListDoc = graphql(`
  query TopUseCases(
    $filters: UseCaseFilter
    $pagination: OffsetPaginationInput
  ) {
    publishedUseCases(filters: $filters, pagination: $pagination) {
      id
      urlSlug
      title
      summary
      slug
      datasetCount
      isIndividualUsecase
      user {
        fullName
        profilePicture {
          url
        }
      }
      organization {
        name
        logo {
          url
        }
      }
      logo {
        url
      }
      geographies {
        id
        name
        code
      }
      metadata {
        metadataItem {
          id
          label
          dataType
        }
        id
        value
      }
      publishers {
        logo {
          url
        }
        name
      }
      sectors {
        id
        name
      }
      created
      modified
      website
      contactEmail
    }
  }
`);

const UseCasesListingPage = () => {
  const getUseCasesList = useQuery([`useCases_list`], () =>
    GraphQL(
      useCasesListDoc,
      {},
      {
        filters: { status: UseCaseStatus.Published },
        pagination: { limit: 6 },
      }
    )
  );
  const router = useRouter();

  return (
    <div className=" container pt-10 md:px-8 lg:pt-20">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 md:px-12 lg:gap-2 lg:px-12 ">
        <div className="flex flex-col gap-2">
          <Text variant="headingXl">Recent UseCases</Text>
          <Text variant="bodyLg" fontWeight="medium">
            Explore freshly updated data use cases gaining momentum across
            CivicDataSpace
          </Text>
        </div>
        <div>
          <Button
            kind="tertiary"
            className="shadow-none border-none bg-transparent px-0 text-primaryText hover:underline outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-interactive-focused)]"
            onClick={() => {
              router.push('/usecases');
            }}
          >
            <span className="flex items-center gap-2">
              <Text variant="bodyLg" fontWeight="semibold" color="inherit">
                Explore all Use Cases
              </Text>
              <Icons.arrowRight size={18} />
            </span>
          </Button>
        </div>
      </div>
      <div className="mt-6 lg:mt-12">
        <Carousel className="flex w-full justify-between">
          <CarouselPrevious />

          {getUseCasesList.isLoading ? (
            <UseCaseListingSkeleton cardCount={3} cardsOnly={true} />
          ) : (
            <CarouselContent className="items-stretch  p-4">
              {getUseCasesList &&
                (getUseCasesList.data?.publishedUseCases?.length ?? 0) > 0 &&
                getUseCasesList.data?.publishedUseCases.map(
                  (item, index) => (
                    <CarouselItem
                      key={item.id}
                      className={cn(
                        'h-2/4 basis-full pl-4 sm:basis-1/2  lg:basis-1/3',
                        Styles.UseCaseList
                      )}
                    >
                      <Card
                        title={item.title || ''}
                        key={index}
                        href={publicHref('usecases', item.urlSlug, item.id)}
                        metadataContent={[
                          {
                            icon: Icons.calendarEvent,
                            label: 'Date',
                            value: formatDate(item.modified) || '',
                            stroke: 1.2,
                          },
                          {
                            icon: Icons.worldPin,
                            label: 'Geography',
                            value:
                              item.geographies && item.geographies.length > 0
                                ? item.geographies
                                    .map((geo) => geo.name)
                                    .join(', ')
                                : '',
                            stroke: 1.2,
                          },
                        ]}
                        leftFooterChips={[
                          {
                            icon: `/Sectors/${item?.sectors?.[0]?.name}.svg`,
                            label: 'Sectors',
                          },
                        ]}
                        rightFooterChips={[
                          {
                            icon: item.isIndividualUsecase
                              ? item?.user?.profilePicture
                                ? mediaUrl(item.user.profilePicture.url)
                                : '/profile.png'
                              : item?.organization?.logo
                                ? mediaUrl(item.organization.logo.url)
                                : '/org.png',
                            label: 'Published by',
                            tooltip:
                              (item.isIndividualUsecase
                                ? item.user?.fullName
                                : item.organization?.name) || 'Published by',
                          },
                        ]}
                        imageUrl={mediaUrl(item.logo?.url)}
                        description={getUseCaseSummaryExcerpt(item.summary)}
                        iconColor="metadata"
                        variation={'collapsed'}
                        // type={[
                        //   {
                        //     label: 'Use Case',
                        //     fillColor: '#fff',
                        //     borderColor: '#000',
                        //   },
                        // ]}
                      />
                    </CarouselItem>
                  )
                )}
            </CarouselContent>
          )}
          <CarouselNext />
        </Carousel>
      </div>
    </div>
  );
};

export default UseCasesListingPage;
