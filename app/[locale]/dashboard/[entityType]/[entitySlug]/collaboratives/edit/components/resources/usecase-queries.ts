import { graphql } from '@/gql';

export const useCaseFormOptionsQuery = graphql(`
  query resourceUseCaseOptions {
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
  }
`);

export const createUseCaseMutation = graphql(`
  mutation resourceCreateUseCase {
    addUseCase {
      ... on TypeUseCase {
        id
      }
      ... on OperationInfo {
        messages {
          message
        }
      }
    }
  }
`);

export const saveUseCaseDetailsMutation = graphql(`
  mutation resourceSaveUseCaseDetails($data: UseCaseInputPartial!) {
    updateUseCase(data: $data) {
      id
    }
  }
`);

export const classifyUseCaseMutation = graphql(`
  mutation resourceClassifyUseCase($input: UpdateUseCaseMetadataInput!) {
    addUpdateUsecaseMetadata(updateMetadataInput: $input) {
      ... on TypeUseCase {
        id
      }
      ... on OperationInfo {
        messages {
          message
        }
      }
    }
  }
`);

export const setUseCaseDatasetsMutation = graphql(`
  mutation resourceSetUseCaseDatasets(
    $useCaseId: String!
    $datasetIds: [UUID!]!
  ) {
    updateUsecaseDatasets(useCaseId: $useCaseId, datasetIds: $datasetIds) {
      ... on TypeUseCase {
        id
      }
      ... on OperationInfo {
        messages {
          message
        }
      }
    }
  }
`);

export const publishUseCaseMutation = graphql(`
  mutation resourcePublishUseCase($useCaseId: String!) {
    publishUseCase(useCaseId: $useCaseId) {
      ... on TypeUseCase {
        id
      }
      ... on OperationInfo {
        messages {
          message
        }
      }
    }
  }
`);

export const deleteUseCaseDraftMutation = graphql(`
  mutation resourceDeleteUseCaseDraft($useCaseId: String!) {
    deleteUseCase(useCaseId: $useCaseId)
  }
`);
