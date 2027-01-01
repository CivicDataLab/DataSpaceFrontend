import { graphql } from '@/gql';

// Shared by the listings and the Collaborative's Add Resource drawer.
export const createDatasetMutationDoc = graphql(`
  mutation GenerateDatasetName($createInput: CreateDatasetInput) {
    addDataset(createInput: $createInput) {
      success
      errors {
        fieldErrors {
          messages
        }
      }
      data {
        id
        title
        created
        datasetType
      }
    }
  }
`);

export const AddUseCase = graphql(`
  mutation Addusecase {
    addUseCase {
      __typename
      ... on TypeUseCase {
        id
        created
      }
    }
  }
`);
