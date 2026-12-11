import { useParams } from 'next/navigation';
import { graphql } from '@/gql';
import {
  OrganizationPublishedDatasetsListQuery,
  UserPublishedDatasetsListQuery,
} from '@/gql/generated/graphql';
import { useQuery } from '@tanstack/react-query';
import { Card, Icon, Spinner, Text } from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { publicHref } from '@/lib/public-link';
import { cn, extractPublisherId, mediaUrl } from '@/lib/utils';
import { Icons } from '@/components/icons';
import { stripMarkdown } from '../../search/components/UnifiedListingComponent';

const userPublishedDatasetsDoc = graphql(`
  query userPublishedDatasetsList($userId: ID!) {
    userPublishedDatasets(userId: $userId) {
      id
      urlSlug
      title
      downloadCount
      id
      title
      tags {
        id
        value
      }
      description
      created
      modified
      isIndividualDataset
      user {
        fullName
        id
        profilePicture {
          url
        }
      }
      metadata {
        metadataItem {
          id
          label
          dataType
        }
        value
      }
      organization {
        name
        logo {
          url
        }
        slug
        id
      }
      sectors {
        name
      }
      formats
    }
  }
`);

const organizationPublishedDatasetsDoc = graphql(`
  query organizationPublishedDatasetsList($organizationId: ID!) {
    organizationPublishedDatasets(organizationId: $organizationId) {
      id
      urlSlug
      title
      downloadCount
      id
      title
      tags {
        id
        value
      }
      description
      created
      modified
      isIndividualDataset
      user {
        fullName
        id
        profilePicture {
          url
        }
      }
      metadata {
        metadataItem {
          id
          label
          dataType
        }
        value
      }
      organization {
        name
        logo {
          url
        }
        slug
        id
      }
      sectors {
        name
      }
      formats
    }
  }
`);

const Datasets = ({ type }: { type: 'organization' | 'Publisher' }) => {
  const params = useParams();
  const id = extractPublisherId(
    String(type === 'organization' ? params.organizationSlug : params.publisherSlug)
  );

  type PublishedDatasetsData =
    | OrganizationPublishedDatasetsListQuery
    | UserPublishedDatasetsListQuery;

  type PublishedDataset =
    | OrganizationPublishedDatasetsListQuery['organizationPublishedDatasets'][number]
    | UserPublishedDatasetsListQuery['userPublishedDatasets'][number];

  const PublishedDatasetsList = useQuery(
    ['publishedDatasets', type, id],
    (): Promise<PublishedDatasetsData> =>
      type === 'organization'
        ? GraphQL(
            organizationPublishedDatasetsDoc,
            {
              // Entity Headers
            },
            { organizationId: id } // ✅ exact match for expected shape
          )
        : GraphQL(
            userPublishedDatasetsDoc,
            {
              // Entity Headers
            },
            { userId: id } // ✅ exact match for expected shape
          )
  );

  const DatasetData = PublishedDatasetsList.data
    ? 'organizationPublishedDatasets' in PublishedDatasetsList.data
      ? PublishedDatasetsList.data.organizationPublishedDatasets
      : PublishedDatasetsList.data.userPublishedDatasets
    : undefined;

  return (
    <div>
      <div
        className={cn(
          'grid w-full grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3'
        )}
      >
        {PublishedDatasetsList.isLoading ? (
          <div className=" flex w-fit justify-center rounded-2 bg-surfaceDefault p-4">
            <Spinner />
          </div>
        ) : (DatasetData?.length ?? 0) > 0 ? (
          DatasetData?.map((item: PublishedDataset, index: number) => (
            <Card
              // type={[
              //   {
              //     label: 'Dataset',
              //     fillColor: '#E9EFF4',
              //     borderColor: '#F9C74F',
              //   },
              // ]}
              key={index}
              title={item.title}
              description={stripMarkdown(item.description || '')}
              metadataContent={[
                {
                  icon: Icons.calendarEvent,
                  label: 'Date',
                  value: '19 July 2024',
                  stroke: 1.2,
                },
                {
                  icon: Icons.fileDownload,
                  label: 'Download',
                  value: item.downloadCount.toString(),
                  stroke: 1.2,
                },
                {
                  icon: Icons.worldPin,
                  label: 'Geography',
                  value: 'India',
                  stroke: 1.2,
                },
              ]}
              tag={item.tags.map((t) => t.value)}
              formats={item.formats}
              leftFooterChips={[
                {
                  icon: `/Sectors/${item.sectors[0]?.name}.svg`,
                  label: 'Sectors',
                },
              ]}
              rightFooterChips={[
                {
                  icon: item.isIndividualDataset
                    ? item?.user?.profilePicture
                      ? mediaUrl(item.user.profilePicture.url)
                      : '/profile.png'
                    : item?.organization?.logo
                      ? mediaUrl(item.organization.logo.url)
                      : '/org.png',
                  label: 'Published by',
                  tooltip:
                    (item.isIndividualDataset
                      ? item.user?.fullName
                      : item.organization?.name) || 'Published by',
                },
              ]}
              variation={'collapsed'}
              iconColor="warning"
              href={publicHref('datasets', item.urlSlug, item.id)}
              withViewButton={false}
            />
          ))
        ) : (
          <>
            <div className="flex h-full w-full grow flex-col items-center justify-center rounded-2 bg-white p-10">
              <div className={'h-100 flex flex-col items-center gap-4'}>
                <Icon
                  source={Icons.addDataset}
                  color="interactive"
                  stroke={1}
                  size={80}
                />

                <Text variant="headingSm" color="subdued">
                  No datasets published yet
                </Text>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Datasets;
