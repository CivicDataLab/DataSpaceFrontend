import { graphql } from '@/gql';

export const UpdateCollaborativeMutation = graphql(`
  mutation updateCollaborative($data: CollaborativeInputPartial!) {
    updateCollaborative(data: $data) {
      __typename
      id
      title
      summary
      created
      modified
      slug
      status
      startedOn
      completedOn
      platformUrl
      logo {
        name
        url
      }
      coverImage {
        name
        url
      }
    }
  }
`);

export const FetchCollaborative = graphql(`
  query CollaborativeData($filters: CollaborativeFilter) {
    collaboratives(filters: $filters) {
      id
      urlSlug
      title
      summary
      platformUrl
      logo {
        name
        url
      }
      coverImage {
        name
        url
      }
      status
      slug
      startedOn
      completedOn
    }
  }
`);

export const UpdateCollaborativeTitleMutation = graphql(`
  mutation updateCollaborativeTitle($data: CollaborativeInputPartial!) {
    updateCollaborative(data: $data) {
      __typename
      id
      title
    }
  }
`);

export const FetchCollaborativeTitle = graphql(`
  query CollaborativeTitle($pk: ID!) {
    collaborative(pk: $pk) {
      id
      title
    }
  }
`);

export const FetchCollaborativeMetadata = graphql(`
  query CollaborativeMetadata($filters: CollaborativeFilter) {
    collaboratives(filters: $filters) {
      id
      metadata {
        metadataItem {
          id
          label
          dataType
        }
        id
        value
      }
      tags {
        id
        value
      }
      sectors {
        id
        name
      }
      sdgs {
        id
        code
        name
        number
      }
      geographies {
        id
        name
        code
        type
      }
    }
  }
`);

export const metadataQueryDoc = graphql(`
  query CollaborativeMetaDataList($filters: MetadataFilter) {
    metadata(filters: $filters) {
      id
      label
      dataStandard
      urn
      dataType
      options
      filterable
    }
  }
`);

export const sectorsListQueryDoc = graphql(`
  query SectorList {
    sectors {
      id
      name
    }
  }
`);

export const sdgsListQueryDoc = graphql(`
  query SDGList {
    sdgs {
      id
      code
      name
      number
    }
  }
`);

export const tagsListQueryDoc = graphql(`
  query TagsList {
    tags {
      id
      value
    }
  }
`);

export const geographiesListQueryDoc = graphql(`
  query GeographiesList {
    geographies {
      id
      name
      code
      type
      parentId {
        id
        name
      }
    }
  }
`);

export const UpdateCollaborativeMetadata = graphql(`
  mutation addUpdateCollaborativeMetadata($updateMetadataInput: UpdateCollaborativeMetadataInput!) {
    addUpdateCollaborativeMetadata(updateMetadataInput: $updateMetadataInput) {
      __typename
      ... on TypeCollaborative {
        id
        metadata {
          metadataItem {
            id
            label
            dataType
          }
          id
          value
        }
        tags {
          id
          value
        }
        sectors {
          id
          name
        }
        sdgs {
          id
          code
          name
          number
        }
        geographies {
          id
          name
          code
          type
        }
      }
    }
  }
`);

export const FetchCollaborativeDatasets = graphql(`
  query CollaborativeDetails($filters: CollaborativeFilter) {
    collaboratives(filters: $filters) {
      id
      title
      datasets {
        id
        title
        modified
        sectors {
          name
        }
      }
    }
  }
`);

export const FetchCollaborativeUseCases = graphql(`
  query CollaborativeUseCaseDetails($filters: CollaborativeFilter) {
    collaboratives(filters: $filters) {
      id
      title
      useCases {
        id
        title
        slug
        modified
        sectors {
          name
        }
      }
    }
  }
`);

export const FetchCollaborativeReview = graphql(`
  query CollabDetails($filters: CollaborativeFilter) {
    collaboratives(filters: $filters) {
      id
      title
      summary
      website
      platformUrl
      metadata {
        metadataItem {
          id
          label
          dataType
        }
        id
        value
      }
      sectors {
        id
        name
      }
      sdgs {
        id
        code
        name
      }
      tags {
        id
        value
      }
      startedOn
      completedOn
      logo {
        name
        url
      }
      coverImage {
        name
        url
      }
      datasets {
        id
        title
        urlSlug
        status
        sectors {
          name
        }
        geographies {
          name
        }
      }
      useCases {
        id
        title
        urlSlug
        status
        sectors {
          name
        }
        geographies {
          name
        }
      }
      publications {
        id
        title
        urlSlug
        status
        sectors {
          name
        }
        geographies {
          name
        }
      }
      events {
        id
        name
        urlSlug
        location
        status
      }
      contactEmail
      status
      slug
      urlSlug
      contributors {
        id
        fullName
        username
        profilePicture {
          url
        }
      }
      supportingOrganizations {
        id
        name
        logo {
          url
          name
        }
      }
      partnerOrganizations {
        id
        name
        logo {
          url
          name
        }
      }
    }
  }
`);

export const publishCollaborativeMutation = graphql(`
  mutation publishCollaborative($collaborativeId: String!) {
    publishCollaborative(collaborativeId: $collaborativeId) {
      ... on TypeCollaborative {
        id
        status
      }
      ... on OperationInfo {
        messages {
          message
        }
      }
    }
  }
`);

// Every link mutation answers under the name `result`, so one function can run any
// of them. One item changes at a time: these never replace the whole list.
export const CollaborativeLinkMutations = {
  dataset: {
    connect: graphql(`
      mutation connectCollaborativeDataset($collaborativeId: String!, $id: UUID!) {
        result: addDatasetToCollaborative(
          collaborativeId: $collaborativeId
          datasetId: $id
        ) {
          ... on TypeCollaborative {
            id
          }
          ... on OperationInfo {
            messages {
              message
            }
          }
        }
      }
    `),
    remove: graphql(`
      mutation disconnectCollaborativeDataset($collaborativeId: String!, $id: UUID!) {
        result: removeDatasetFromCollaborative(
          collaborativeId: $collaborativeId
          datasetId: $id
        ) {
          ... on TypeCollaborative {
            id
          }
          ... on OperationInfo {
            messages {
              message
            }
          }
        }
      }
    `),
  },
  usecase: {
    connect: graphql(`
      mutation connectCollaborativeUseCase($collaborativeId: String!, $id: String!) {
        result: addUsecaseToCollaborative(
          collaborativeId: $collaborativeId
          usecaseId: $id
        ) {
          ... on TypeCollaborative {
            id
          }
          ... on OperationInfo {
            messages {
              message
            }
          }
        }
      }
    `),
    remove: graphql(`
      mutation disconnectCollaborativeUseCase($collaborativeId: String!, $id: String!) {
        result: removeUsecaseFromCollaborative(
          collaborativeId: $collaborativeId
          usecaseId: $id
        ) {
          ... on TypeCollaborative {
            id
          }
          ... on OperationInfo {
            messages {
              message
            }
          }
        }
      }
    `),
  },
  publication: {
    connect: graphql(`
      mutation connectCollaborativePublication($collaborativeId: String!, $id: UUID!) {
        result: addPublicationToCollaborative(
          collaborativeId: $collaborativeId
          publicationId: $id
        ) {
          ... on TypeCollaborative {
            id
          }
          ... on OperationInfo {
            messages {
              message
            }
          }
        }
      }
    `),
    remove: graphql(`
      mutation disconnectCollaborativePublication($collaborativeId: String!, $id: UUID!) {
        result: removePublicationFromCollaborative(
          collaborativeId: $collaborativeId
          publicationId: $id
        ) {
          ... on TypeCollaborative {
            id
          }
          ... on OperationInfo {
            messages {
              message
            }
          }
        }
      }
    `),
  },
  event: {
    connect: graphql(`
      mutation connectCollaborativeEvent($collaborativeId: String!, $id: UUID!) {
        result: addEventToCollaborative(
          collaborativeId: $collaborativeId
          eventId: $id
        ) {
          ... on TypeCollaborative {
            id
          }
          ... on OperationInfo {
            messages {
              message
            }
          }
        }
      }
    `),
    remove: graphql(`
      mutation disconnectCollaborativeEvent($collaborativeId: String!, $id: UUID!) {
        result: removeEventFromCollaborative(
          collaborativeId: $collaborativeId
          eventId: $id
        ) {
          ... on TypeCollaborative {
            id
          }
          ... on OperationInfo {
            messages {
              message
            }
          }
        }
      }
    `),
  },
};
