'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { graphql } from '@/gql';
import {
  AssetUsage,
  MetadataModels,
  PromptDomain,
  PromptTaskType,
  TargetLanguage,
  TargetModelType,
  UpdateDatasetInput,
  UpdateMetadataInput,
  UpdatePromptMetadataInput,
} from '@/gql/generated/graphql';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Combobox,
  RadioGroup,
  RadioItem,
  SectionCard,
  Select,
  TextField,
  toast,
} from 'opub-ui';

import { formSaveStatus } from '@/app/[locale]/dashboard/[entityType]/[entitySlug]/provider-flow/edit-status';
import { RichTextEditor } from '@/components/RichTextEditor';
import { useDatasetLicenses } from '@/hooks/useDatasetLicenses';
import { GraphQL } from '@/lib/api';
import { enumValues } from '@/lib/enumValues';
import type { UploadImage } from '@/lib/image-upload';
import { uploadImage } from '../../../../upload-image';
import DatasetLoading from '../../../components/loading-dataset';
import { invalidateDatasetReview } from '../dataset-summary';
import { useDatasetEditStatus } from '../context';

const sectorsListQueryDoc = graphql(`
  query SectorList {
    sectors {
      id
      name
    }
  }
`);

const tagsListQueryDoc = graphql(`
  query TagsList {
    tags {
      id
      value
    }
  }
`);

const geographiesListQueryDoc = graphql(`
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

const datasetMetadataQueryDoc = graphql(`
  query MetadataValues($filters: DatasetFilter) {
    datasets(filters: $filters) {
      title
      id
      urlSlug
      description
      datasetType
      tags {
        id
        value
      }
      sectors {
        id
        name
      }
      geographies {
        id
        name
        code
        type
      }
      license
      metadata {
        metadataItem {
          id
          label
          dataType
        }
        id
        value
      }
      accessType
      promptMetadata
    }
  }
`);

const metadataQueryDoc = graphql(`
  query MetaDataList($filters: MetadataFilter) {
    metadata(filters: $filters) {
      id
      label
      dataStandard
      urn
      dataType
      options
      validator
      type
      model
      enabled
      filterable
    }
  }
`);

// Mutation to update prompt-specific metadata
const updatePromptMetadataMutationDoc = graphql(`
  mutation UpdatePromptMetadata($updateInput: UpdatePromptMetadataInput!) {
    updatePromptMetadata(updateInput: $updateInput) {
      success
      errors {
        fieldErrors {
          field
          messages
        }
        nonFieldErrors
      }
      data {
        id
        taskType
        targetLanguages
        domain
      }
    }
  }
`);

const updateDatasetTitleMutationDoc = graphql(`
  mutation SaveTitle($updateDatasetInput: UpdateDatasetInput!) {
    updateDataset(updateDatasetInput: $updateDatasetInput) {
      __typename
      ... on TypeDataset {
        id
        title
        created
      }
      ... on OperationInfo {
        messages {
          kind
          message
        }
      }
    }
  }
`);

const updateMetadataMutationDoc = graphql(`
  mutation SaveMetadata($UpdateMetadataInput: UpdateMetadataInput!) {
    addUpdateDatasetMetadata(updateMetadataInput: $UpdateMetadataInput) {
      success
      errors {
        fieldErrors {
          field
          messages
        }
        nonFieldErrors
      }
      data {
        id
        description
        title
        tags {
          id
          value
        }
        sectors {
          id
          name
        }
        geographies {
          id
          name
          code
          type
        }
        license
        accessType
        metadata {
          metadataItem {
            id
            label
            dataType
          }
          id
          value
        }
      }
    }
  }
`);

interface DatasetMetadataSource {
  title?: string | null;
  description?: string | null;
  license?: string | null;
  metadata?: Array<{
    value?: string | null;
    metadataItem: { id: string; dataType: string };
  }> | null;
  sectors?: Array<{ id: string; name?: string | null }> | null;
  tags?: Array<{ id: string; value?: string | null }> | null;
  geographies?: Array<{ id: string; name?: string | null }> | null;
}

interface MetadataFormItem {
  id: string;
  label: string;
  dataType: string;
  options?: string[] | null;
  enabled?: boolean | null;
  value?: string | null;
}

interface OptionItem {
  label: string;
  value: string;
}

type FormFieldValue =
  string | number | boolean | null | OptionItem | OptionItem[];

interface MetadataFormData {
  [key: string]: FormFieldValue;
  title: string;
  description: string;
  sectors: OptionItem[];
  license: string | null;
  tags: OptionItem[];
  geographies: OptionItem[];
  isPublic: boolean;
}

function isRichTextEmpty(html?: string | null): boolean {
  if (!html) return true;
  return html.replace(/<(.|\n)*?>/g, '').trim().length === 0;
}

function optionValue(item: unknown): unknown {
  if (typeof item === 'object' && item !== null && 'value' in item) {
    return item.value;
  }
  return item;
}

function fieldToMetadataValue(field: FormFieldValue): string {
  if (Array.isArray(field)) {
    return field.map(optionValue).join(', ');
  }
  return String(field ?? '');
}

function sameField(
  left: FormFieldValue | undefined,
  right: FormFieldValue | undefined
): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    const leftValues = Array.isArray(left) ? left.map(optionValue) : [];
    const rightValues = Array.isArray(right) ? right.map(optionValue) : [];
    return JSON.stringify(leftValues) === JSON.stringify(rightValues);
  }
  return left === right;
}

function formDiffers(current: MetadataFormData, saved: MetadataFormData): boolean {
  const keys = new Set([...Object.keys(current), ...Object.keys(saved)]);
  for (const key of keys) {
    if (!sameField(current[key], saved[key])) return true;
  }
  return false;
}

function DraftTextField({
  value,
  onDraftDirty,
  onCommit,
  ...props
}: {
  value: string;
  onDraftDirty: (dirty: boolean, value: string) => void;
  onCommit: (value: string) => void;
  name: string;
  label: string;
  type?: 'text' | 'url' | 'date';
  disabled?: boolean;
  max?: string;
  requiredIndicator?: boolean;
  error?: string;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const onDraftDirtyRef = useRef(onDraftDirty);

  useEffect(() => {
    onDraftDirtyRef.current = onDraftDirty;
  });

  useEffect(() => {
    if (focused.current) return;
    setDraft(value);
    onDraftDirtyRef.current(false, value);
  }, [value]);

  return (
    <TextField
      {...props}
      value={draft}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={(next) => {
        if (!focused.current) return;
        setDraft(next);
        onDraftDirtyRef.current(next !== value, next);
      }}
      onBlur={(event) => {
        focused.current = false;
        const target = event?.target;
        const raw =
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement
            ? target.value
            : draft;
        const next = raw.trim();
        setDraft(next);
        onDraftDirtyRef.current(next !== value, next);
        if (next !== value) onCommit(next);
      }}
    />
  );
}

function DraftDescription({
  value,
  onDraftDirty,
  onCommit,
  onUploadImage,
  error,
}: {
  value: string;
  onDraftDirty: (dirty: boolean, value: string) => void;
  onCommit: (value: string) => void;
  onUploadImage: UploadImage;
  error?: string;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const edited = useRef(false);
  const onDraftDirtyRef = useRef(onDraftDirty);

  useEffect(() => {
    onDraftDirtyRef.current = onDraftDirty;
  });

  useEffect(() => {
    if (focused.current) return;
    setDraft(value);
    onDraftDirtyRef.current(false, value);
  }, [value]);

  return (
    <RichTextEditor
      label="Description *"
      value={draft}
      placeholder="Enter dataset description..."
      onUploadImage={onUploadImage}
      helpText={`Character limit: ${draft.length}/1000`}
      error={error}
      onChange={(next) => {
        focused.current = true;
        edited.current = true;
        setDraft(next);
        onDraftDirtyRef.current(next !== value, next);
      }}
      onBlur={(next) => {
        focused.current = false;
        if (!edited.current || next === value) {
          edited.current = false;
          setDraft(value);
          onDraftDirtyRef.current(false, value);
          return;
        }
        edited.current = false;
        setDraft(next);
        onCommit(next);
      }}
    />
  );
}

function isSelectionMissing(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value.length === 0;
  return !value;
}

function readStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is string => typeof item === 'string' && item.length > 0
  );
}

type PromptMetadataFormState = {
  taskType?: string;
  domain?: string;
  targetLanguages?: string[];
  targetModelTypes?: string[];
};

function promptStateFromDataset(dataset?: {
  promptMetadata?: unknown;
} | null): PromptMetadataFormState {
  let raw = dataset?.promptMetadata;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      raw = null;
    }
  }
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const meta = raw as Record<string, unknown>;
  const taskType = meta.task_type ?? meta.taskType;
  const domain = meta.domain;
  return {
    taskType: typeof taskType === 'string' && taskType ? taskType : undefined,
    domain: typeof domain === 'string' && domain ? domain : undefined,
    targetLanguages: readStringList(
      meta.target_languages ?? meta.targetLanguages
    ),
    targetModelTypes: readStringList(
      meta.target_model_types ?? meta.targetModelTypes
    ),
  };
}

function asOptionItems(value: FormFieldValue | undefined): OptionItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item): item is OptionItem =>
      typeof item === 'object' &&
      item !== null &&
      'label' in item &&
      'value' in item
  );
}

export function EditMetadata({ id }: { id: string }) {
  const params = useParams<{
    entityType: string;
    entitySlug: string;
    id: string;
  }>();

  const queryClient = useQueryClient();
  const PROMPT_METADATA_SUCCESS_TOAST_ID = 'dataset-prompt-metadata-success';
  const PROMPT_METADATA_ERROR_TOAST_ID = 'dataset-prompt-metadata-error';
  const DATASET_METADATA_SUCCESS_TOAST_ID = 'dataset-metadata-save-success';
  const DATASET_METADATA_ERROR_TOAST_ID = 'dataset-metadata-save-error';
  const getErrorMessage = (err: unknown, fallback: string) =>
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof err.message === 'string' &&
    err.message.trim()
      ? err.message.trim()
      : fallback;

  const getDatasetMetadata = useQuery(
    [`metadata_values_query_${params.id}`],
    () =>
      GraphQL(
        datasetMetadataQueryDoc,
        {
          [params.entityType]: params.entitySlug,
        },
        { filters: { id: params.id } }
      ),
    {
      refetchOnMount: true,
      refetchOnReconnect: true,
    }
  );

  const getSectorsList = useQuery([`sectors_list_query`], () =>
    GraphQL(sectorsListQueryDoc, {
      [params.entityType]: params.entitySlug,
    })
  );

  const getTagsList = useQuery([`tags_list_query`], () =>
    GraphQL(tagsListQueryDoc, {
      [params.entityType]: params.entitySlug,
    })
  );

  const getGeographiesList = useQuery([`geographies_list_query`], () =>
    GraphQL(geographiesListQueryDoc, {
      [params.entityType]: params.entitySlug,
    })
  );

  const getMetaDataListQuery = useQuery([`metadata_fields_list_${id}`], () =>
    GraphQL(
      metadataQueryDoc,
      {
        [params.entityType]: params.entitySlug,
      },
      {
        filters: {
          model: 'DATASET' as MetadataModels,
          enabled: true,
        },
      }
    )
  );

  const { licenses } = useDatasetLicenses();

  const [isTagsListUpdated, setIsTagsListUpdated] = useState(false);

  // State for prompt metadata fields
  const [promptMetadataState, setPromptMetadataState] =
    useState<PromptMetadataFormState>(() =>
      promptStateFromDataset(getDatasetMetadata.data?.datasets?.[0])
    );

  // Mutation for updating prompt metadata
  const updatePromptMetadataMutation = useMutation(
    (data: { updateInput: UpdatePromptMetadataInput }) =>
      GraphQL(
        updatePromptMetadataMutationDoc,
        {
          [params.entityType]: params.entitySlug,
        },
        data
      ),
    {
      onSuccess: (res) => {
        if (res.updatePromptMetadata.success) {
          toast('Prompt metadata updated successfully!', {
            id: PROMPT_METADATA_SUCCESS_TOAST_ID,
          });
          queryClient.invalidateQueries({
            queryKey: [`metadata_values_query_${params.id}`],
          });
          invalidateDatasetReview(queryClient, params.id);
        } else {
          const responseError =
            res.updatePromptMetadata?.errors?.fieldErrors?.[0]?.messages?.[0] ||
            res.updatePromptMetadata?.errors?.nonFieldErrors?.[0] ||
            'Unable to update prompt metadata right now. Please try again.';
          toast(`Error: ${responseError}`, {
            id: PROMPT_METADATA_ERROR_TOAST_ID,
          });
        }
      },
      onError: (err: unknown) => {
        toast(
          `Error: ${getErrorMessage(err, 'Unable to update prompt metadata right now. Please try again.')}`,
          { id: PROMPT_METADATA_ERROR_TOAST_ID }
        );
      },
    }
  );

  // Function to save prompt metadata
  const savePromptMetadata = (updates: Partial<typeof promptMetadataState>) => {
    const newState = { ...promptMetadataState, ...updates };
    setPromptMetadataState(newState);

    updatePromptMetadataMutation.mutate({
      updateInput: {
        dataset: params.id,
        taskType: newState.taskType as UpdatePromptMetadataInput['taskType'],
        domain: newState.domain as UpdatePromptMetadataInput['domain'],
        targetLanguages: newState.targetLanguages,
        targetModelTypes: newState.targetModelTypes,
      },
    });
  };

  const updateMetadataMutation = useMutation(
    (data: { UpdateMetadataInput: UpdateMetadataInput }) =>
      GraphQL(
        updateMetadataMutationDoc,
        {
          [params.entityType]: params.entitySlug,
        },
        data
      ),
    {
      onSuccess: (res) => {
        if (res.addUpdateDatasetMetadata.success) {
          toast('Details updated successfully!', {
            id: DATASET_METADATA_SUCCESS_TOAST_ID,
          });
          queryClient.invalidateQueries({
            queryKey: [`metadata_values_query_${params.id}`],
          });
          queryClient.invalidateQueries({
            queryKey: [`metadata_fields_list_${id}`],
          });
          void queryClient.invalidateQueries({
            queryKey: [`dataset_title_${params.id}`],
          });
          invalidateDatasetReview(queryClient, params.id);
          if (isTagsListUpdated) {
            getTagsList.refetch();
            setIsTagsListUpdated(false);
          }
        } else {
          const responseError =
            res.addUpdateDatasetMetadata?.errors?.fieldErrors?.[0]
              ?.messages?.[0] ||
            res.addUpdateDatasetMetadata?.errors?.nonFieldErrors?.[0] ||
            'Unable to update details right now. Please try again.';
          toast(`Error: ${responseError}`, {
            id: DATASET_METADATA_ERROR_TOAST_ID,
          });
        }
      },
      onError: (err: unknown) => {
        toast(
          `Error: ${getErrorMessage(err, 'Unable to update details right now. Please try again.')}`,
          { id: DATASET_METADATA_ERROR_TOAST_ID }
        );
      },
    }
  );

  const DATASET_TITLE_SAVE_ERROR_TOAST_ID = 'dataset-title-save-error';
  const updateDatasetTitleMutation = useMutation(
    (data: { updateDatasetInput: UpdateDatasetInput }) =>
      GraphQL(
        updateDatasetTitleMutationDoc,
        {
          [params.entityType]: params.entitySlug,
        },
        data
      ),
    {
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: [`dataset_title_${params.id}`],
        });
        void queryClient.invalidateQueries({
          queryKey: [`metadata_values_query_${params.id}`],
        });
        invalidateDatasetReview(queryClient, params.id);
      },
      onError: (err: unknown) => {
        toast(
          getErrorMessage(err, 'Unable to update dataset title right now.'),
          {
            id: DATASET_TITLE_SAVE_ERROR_TOAST_ID,
          }
        );
      },
    }
  );

  const defaultValuesPrepFn = (
    dataset?: DatasetMetadataSource
  ): MetadataFormData => {
    const defaultVal: MetadataFormData = {
      title: '',
      description: '',
      sectors: [],
      license: null,
      tags: [],
      geographies: [],
      isPublic: true,
    };

    if (!dataset) {
      return defaultVal;
    }

    if ((dataset?.metadata || []).length > 0) {
      (dataset?.metadata || []).map((field) => {
        if (field.metadataItem.dataType === 'MULTISELECT' && field.value) {
          defaultVal[field.metadataItem.id] = field.value
            .split(', ')
            .map((value: string) => ({
              label: value,
              value: value,
            }));
        } else if (!field.value) {
          defaultVal[field.metadataItem.id] = null;
        } else {
          defaultVal[field.metadataItem.id] = field.value;
        }
      });
    }

    defaultVal['title'] = dataset?.title || '';
    defaultVal['description'] = dataset?.description || '';

    defaultVal['sectors'] =
      dataset?.sectors?.map((sector) => {
        return {
          label: sector.name || '',
          value: sector.id,
        };
      }) || [];

    defaultVal['license'] = dataset?.license || null;

    defaultVal['tags'] =
      dataset?.tags?.map((tag) => {
        return {
          label: tag.value || '',
          value: tag.id,
        };
      }) || [];

    defaultVal['geographies'] =
      dataset?.geographies?.map((geo) => {
        return {
          label: geo.name || '',
          value: geo.id,
        };
      }) || [];

    defaultVal['isPublic'] = true;

    return defaultVal;
  };

  const [formData, setFormData] = useState(
    defaultValuesPrepFn(getDatasetMetadata?.data?.datasets?.[0])
  );
  const [previousFormData, setPreviousFormData] = useState(formData);
  const formDataRef = useRef(formData);
  // Load the server record once. Later refetches are a new object for the same
  // dataset and were replacing text the user was still typing.
  const [hydratedForId, setHydratedForId] = useState<string | null>(null);
  const loadedDataset = getDatasetMetadata.data?.datasets?.[0];
  if (loadedDataset && hydratedForId !== params.id) {
    const initial = defaultValuesPrepFn(loadedDataset);
    setHydratedForId(params.id);
    setFormData(initial);
    setPreviousFormData(initial);
    setPromptMetadataState(promptStateFromDataset(loadedDataset));
  }

  useEffect(() => {
    formDataRef.current = formData;
  }, [formData]);

  const draftFields = useRef(new Set<string>());
  const drafts = useRef<Record<string, string>>({});
  const [hasDraft, setHasDraft] = useState(false);
  const setDraftDirty = useCallback(
    (field: string, isDirty: boolean, value: string) => {
      const fields = draftFields.current;
      const wasDirty = fields.has(field);
      if (isDirty) {
        fields.add(field);
        drafts.current[field] = value;
      } else {
        fields.delete(field);
        delete drafts.current[field];
      }
      if (wasDirty !== isDirty) setHasDraft(fields.size > 0);
    },
    []
  );

  const serverTitle = loadedDataset?.title;
  useEffect(() => {
    if (!serverTitle || draftFields.current.has('title')) return;
    setFormData((prev) =>
      prev.title === serverTitle ? prev : { ...prev, title: serverTitle }
    );
    setPreviousFormData((prev) =>
      prev.title === serverTitle ? prev : { ...prev, title: serverTitle }
    );
  }, [serverTitle]);

  const handleChange = (field: string, value: FormFieldValue) => {
    formDataRef.current = {
      ...formDataRef.current,
      [field]: value,
    };

    setFormData((prevData) => {
      const nextData = {
        ...prevData,
        [field]: value,
      };
      return nextData;
    });
  };

  const getUpdateInput = (
    updatedData: MetadataFormData
  ): UpdateMetadataInput | null => {
    const changedFields: Record<string, FormFieldValue> = {};

    for (const key in updatedData) {
      const newValue = updatedData[key];
      const prevValue = previousFormData[key];

      const isArray = Array.isArray(newValue);

      const normalize = (val: FormFieldValue) =>
        isArray && Array.isArray(val) ? val.map(optionValue) : val;

      const newNormalized = normalize(newValue);
      const prevNormalized = normalize(prevValue);

      const hasChanged = isArray
        ? JSON.stringify(newNormalized) !== JSON.stringify(prevNormalized)
        : newNormalized !== prevNormalized;

      if (hasChanged) {
        changedFields[key] = newValue;
      }
    }

    if (Object.keys(changedFields).length === 0) return null;

    const metadataFieldIds = new Set(
      (getMetaDataListQuery.data?.metadata ?? []).map((item) => item.id)
    );
    const metadataChanged = Object.keys(changedFields).some((key) =>
      metadataFieldIds.has(key)
    );
    // addUpdateDatasetMetadata replaces the whole metadata set. A partial list
    // deletes the fields that were not in this save, including Source Website.
    const metadata = metadataChanged
      ? Object.keys(updatedData)
          .filter((key) => metadataFieldIds.has(key))
          .map((key) => ({
            id: key,
            value: fieldToMetadataValue(updatedData[key]),
          }))
          .filter((item) => item.value !== '')
      : [];

    return {
      dataset: id,
      metadata,
      ...(typeof changedFields.license === 'string' && {
        license: changedFields.license as UpdateMetadataInput['license'],
      }),
      ...(typeof changedFields.accessType === 'string' && {
        accessType:
          changedFields.accessType as UpdateMetadataInput['accessType'],
      }),
      ...(changedFields.description !== undefined && {
        description: String(changedFields.description),
      }),
      ...(changedFields.tags && {
        tags: asOptionItems(changedFields.tags).map((item) => item.label),
      }),
      ...(changedFields.sectors && {
        sectors: asOptionItems(changedFields.sectors).map((item) => item.value),
      }),
      ...(changedFields.geographies && {
        geographies: asOptionItems(changedFields.geographies).map((item) =>
          parseInt(item.value, 10)
        ),
      }),
    };
  };

  const handleSave = (updatedData: MetadataFormData) => {
    const updateInput = getUpdateInput(updatedData);
    if (!updateInput) return;

    updateMetadataMutation.mutate(
      { UpdateMetadataInput: updateInput },
      {
        onSuccess: (res) => {
          if (res.addUpdateDatasetMetadata.success) {
            setPreviousFormData(updatedData);
          }
        },
      }
    );
  };

  const {
    stepShowErrors,
    setStatus,
    registerBeforeNavigateHandler,
    setMetadataCompleted,
  } = useDatasetEditStatus();

  useEffect(() => {
    const handleSaveAsync = async (updatedData: MetadataFormData) => {
      const trimmedTitle = String(updatedData.title ?? '').trim();
      const currentTitle = getDatasetMetadata.data?.datasets?.[0]?.title;
      if (trimmedTitle && trimmedTitle !== currentTitle) {
        const titleResult = await updateDatasetTitleMutation.mutateAsync({
          updateDatasetInput: {
            dataset: params.id,
            title: trimmedTitle,
          },
        });
        if (titleResult.updateDataset.__typename === 'TypeDataset') {
          setPreviousFormData((prev) => ({ ...prev, title: trimmedTitle }));
        }
      }

      const updateInput = getUpdateInput(updatedData);
      if (!updateInput) return;

      const metadataResult = await updateMetadataMutation.mutateAsync({
        UpdateMetadataInput: updateInput,
      });
      if (metadataResult.addUpdateDatasetMetadata.success) {
        setPreviousFormData(updatedData);
      }
    };

    registerBeforeNavigateHandler(() =>
      handleSaveAsync({ ...formDataRef.current, ...drafts.current })
    );

    return () => {
      registerBeforeNavigateHandler(null);
    };
    // getUpdateInput reads previousFormData; formDataRef is read at handler invocation time
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    registerBeforeNavigateHandler,
    updateMetadataMutation,
    updateDatasetTitleMutation,
    params.id,
    getDatasetMetadata.data,
  ]);

  function formValueAsString(value: FormFieldValue): string {
    return typeof value === 'string' ? value : '';
  }

  function renderInputField(metadataFormItem: MetadataFormItem) {
    if (metadataFormItem.dataType === 'STRING') {
      return (
        <div key={metadataFormItem.id} className="w-full ">
          <DraftTextField
            name={metadataFormItem.id}
            label={metadataFormItem.label}
            value={formValueAsString(formData[metadataFormItem.id])}
            onDraftDirty={(dirty, next) =>
              setDraftDirty(metadataFormItem.id, dirty, next)
            }
            onCommit={(next) => {
              handleChange(metadataFormItem.id, next);
              handleSave(formDataRef.current);
            }}
          />
        </div>
      );
    }

    if (metadataFormItem.dataType === 'SELECT') {
      return (
        <div key={metadataFormItem.id} className="w-full ">
          <Combobox
            variant="bright"
            name={metadataFormItem.id}
            list={(metadataFormItem.options || []).map((option) => ({
              label: option,
              value: option,
            }))}
            label={metadataFormItem.label}
            displaySelected
            onChange={(value) => {
              handleChange(metadataFormItem.id, value);
              handleSave(formDataRef.current);
            }}
          />
        </div>
      );
    }

    if (metadataFormItem.dataType === 'MULTISELECT') {
      const prefillData = metadataFormItem.value ? metadataFormItem.value : [];

      return (
        <div key={metadataFormItem.id} className="w-full ">
          <Combobox
            variant="bright"
            name={metadataFormItem.id}
            list={[
              ...((metadataFormItem.options || []).map((option) => ({
                label: option,
                value: option,
              })) || []),
            ]}
            label={metadataFormItem.label}
            displaySelected
            selectedValue={prefillData}
            onChange={(value) => {
              handleChange(metadataFormItem.id, value);
              handleSave(formDataRef.current);
            }}
          />
        </div>
      );
    }
    if (metadataFormItem.dataType === 'URL') {
      return (
        <div key={metadataFormItem.id} className="w-full">
          <DraftTextField
            name={metadataFormItem.id}
            type="url"
            value={formValueAsString(formData[metadataFormItem.id])}
            label={metadataFormItem.label}
            disabled={
              getMetaDataListQuery.isLoading || !metadataFormItem.enabled
            }
            onDraftDirty={(dirty, next) =>
              setDraftDirty(metadataFormItem.id, dirty, next)
            }
            onCommit={(next) => {
              handleChange(metadataFormItem.id, next);
              handleSave(formDataRef.current);
            }}
          />
        </div>
      );
    }

    if (metadataFormItem.dataType === 'DATE') {
      return (
        <div key={metadataFormItem.id} className="w-full">
          <DraftTextField
            type="date"
            name={metadataFormItem.id}
            max={new Date().toISOString().split('T')[0]}
            value={formValueAsString(formData[metadataFormItem.id])}
            label={metadataFormItem.label}
            disabled={
              getMetaDataListQuery.isLoading || !metadataFormItem.enabled
            }
            onDraftDirty={(dirty, next) =>
              setDraftDirty(metadataFormItem.id, dirty, next)
            }
            onCommit={(next) => {
              handleChange(metadataFormItem.id, next);
              handleSave(formDataRef.current);
            }}
          />
        </div>
      );
    }

    // Add more conditions for other data types as needed
    return null;
  }

  const saving =
    updateMetadataMutation.isLoading || updateDatasetTitleMutation.isLoading;
  const dirty = hasDraft || formDiffers(formData, previousFormData);
  const nextStatus = formSaveStatus(saving, dirty);

  useEffect(() => {
    setStatus(nextStatus);
  }, [nextStatus, setStatus]);

  const isPromptDataset =
    getDatasetMetadata.data?.datasets?.[0]?.datasetType === 'PROMPT';
  const promptMetadataComplete =
    !isPromptDataset ||
    (!isSelectionMissing(promptMetadataState.taskType) &&
      !isSelectionMissing(promptMetadataState.domain) &&
      !isSelectionMissing(promptMetadataState.targetLanguages) &&
      !isSelectionMissing(promptMetadataState.targetModelTypes));

  useEffect(() => {
    setMetadataCompleted(
      Boolean(formData.title?.trim()) &&
        !isRichTextEmpty(formData.description) &&
        asOptionItems(formData.sectors).length > 0 &&
        asOptionItems(formData.tags).length > 0 &&
        Boolean(formData.license) &&
        promptMetadataComplete
    );
  }, [
    formData.title,
    formData.description,
    formData.sectors,
    formData.tags,
    formData.license,
    promptMetadataComplete,
    setMetadataCompleted,
  ]);

  const saveTitle = (title: string) => {
    const trimmed = title.trim();
    if (!trimmed || trimmed === getDatasetMetadata.data?.datasets?.[0]?.title) {
      return;
    }
    updateDatasetTitleMutation.mutate(
      {
        updateDatasetInput: {
          dataset: params.id,
          title: trimmed,
        },
      },
      {
        onSuccess: (res) => {
          if (res.updateDataset.__typename === 'TypeDataset') {
            setPreviousFormData((prev) => ({ ...prev, title: trimmed }));
          }
        },
      }
    );
  };

  const metadataFields = getMetaDataListQuery?.data?.metadata ?? [];
  const sourceUrlFields = metadataFields.filter(
    (item) => item.dataType === 'URL'
  );
  const sourceDateFields = metadataFields.filter(
    (item) => item.dataType === 'DATE'
  );
  const additionalMetadataFields = metadataFields.filter(
    (item) => item.dataType !== 'URL' && item.dataType !== 'DATE'
  );

  const metadataReady =
    !getTagsList?.isLoading &&
    !getSectorsList?.isLoading &&
    !getGeographiesList?.isLoading &&
    !getDatasetMetadata.isLoading;

  useEffect(() => {
    if (!metadataReady) return;
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    document.getElementById(hash)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }, [metadataReady]);

  const sectorsError =
    stepShowErrors && asOptionItems(formData.sectors).length === 0
      ? 'Sector is required'
      : undefined;
  const tagsError =
    stepShowErrors && asOptionItems(formData.tags).length === 0
      ? 'Tags are required'
      : undefined;
  const licenseError =
    stepShowErrors && !formData.license ? 'License is required' : undefined;

  const taskTypeError =
    stepShowErrors &&
    isPromptDataset &&
    isSelectionMissing(promptMetadataState.taskType)
      ? 'Task Type is required'
      : undefined;
  const domainError =
    stepShowErrors &&
    isPromptDataset &&
    isSelectionMissing(promptMetadataState.domain)
      ? 'Domain is required'
      : undefined;
  const targetLanguagesError =
    stepShowErrors &&
    isPromptDataset &&
    isSelectionMissing(promptMetadataState.targetLanguages)
      ? 'Target Languages are required'
      : undefined;
  const targetModelTypesError =
    stepShowErrors &&
    isPromptDataset &&
    isSelectionMissing(promptMetadataState.targetModelTypes)
      ? 'Target Model Types are required'
      : undefined;

  return (
    <>
      {metadataReady ? (
          <div className="flex flex-col gap-4">
            <div id="basic-information">
              <SectionCard
                title="Basic Information"
                description="Name and describe this content so people can find and understand it."
              >
                <div className="flex flex-col gap-4">
                  <DraftTextField
                    name="title"
                    label="Dataset name"
                    requiredIndicator
                    value={formData.title}
                    error={
                      stepShowErrors && !formData.title.trim()
                        ? 'Dataset name is required'
                        : undefined
                    }
                    onDraftDirty={(dirty, next) =>
                      setDraftDirty('title', dirty, next)
                    }
                    onCommit={(next) => {
                      handleChange('title', next);
                      saveTitle(next);
                    }}
                  />
                  <DraftDescription
                    value={formData.description}
                    onUploadImage={(file) =>
                      uploadImage(file, {
                        usedIn: AssetUsage.Datasets,
                        urlSlug:
                          getDatasetMetadata.data?.datasets?.[0]?.urlSlug,
                        ownerArgs: { [params.entityType]: params.entitySlug },
                      })
                    }
                    error={
                      stepShowErrors && isRichTextEmpty(formData.description)
                        ? 'Description is required'
                        : undefined
                    }
                    onDraftDirty={(dirty, next) =>
                      setDraftDirty('description', dirty, next)
                    }
                    onCommit={(next) => {
                      handleChange('description', next);
                      handleSave(formDataRef.current);
                    }}
                  />
                </div>
              </SectionCard>
            </div>

            <SectionCard
              title="Classification"
              description="Add sectors and topics to help people discover this content."
            >
              <div className="flex flex-col gap-4">
                <Combobox
                  variant="bright"
                  displaySelected
                  label="Sector"
                  requiredIndicator
                  list={
                    getSectorsList.data?.sectors?.map((item) => {
                      return { label: item.name, value: item.id };
                    }) || []
                  }
                  name="sectors"
                  selectedValue={formData.sectors}
                  error={sectorsError}
                  onChange={(value) => {
                    const next = Array.isArray(value) ? value : [];
                    handleChange('sectors', next);
                    handleSave(formDataRef.current);
                  }}
                />
                <Combobox
                  variant="bright"
                  displaySelected
                  label="Geography"
                  name="geographies"
                  list={
                    getGeographiesList?.data?.geographies?.map((item) => ({
                      label: `${item.name}${item.parentId ? ` (${item.parentId.name})` : ''}`,
                      value: item.id,
                    })) || []
                  }
                  selectedValue={formData.geographies}
                  onChange={(value) => {
                    const next = Array.isArray(value) ? value : [];
                    handleChange('geographies', next);
                    handleSave(formDataRef.current);
                  }}
                />
                <Combobox
                  variant="bright"
                  displaySelected
                  name="tags"
                  list={
                    getTagsList.data?.tags?.map((item) => ({
                      label: item.value,
                      value: item.id,
                    })) || []
                  }
                  key={`tags-${getTagsList.data?.tags?.length}`}
                  label="Tags"
                  requiredIndicator
                  creatable
                  selectedValue={formData.tags}
                  error={tagsError}
                  onChange={(value) => {
                    setIsTagsListUpdated(true);
                    const next = Array.isArray(value) ? value : [];
                    handleChange('tags', next);
                    handleSave(formDataRef.current);
                  }}
                />
              </div>
            </SectionCard>

            {sourceUrlFields.length > 0 || sourceDateFields.length > 0 ? (
              <SectionCard title="Source Information">
                <div className="grid gap-4 lg:grid-cols-2">
                  {sourceUrlFields.map((item) => renderInputField(item))}
                  {sourceDateFields.map((item) => renderInputField(item))}
                </div>
              </SectionCard>
            ) : null}

            {additionalMetadataFields.length > 0 ? (
              <SectionCard title="Additional Information">
                <div className="flex flex-col gap-4">
                  {additionalMetadataFields
                    .filter((item) => item.dataType === 'MULTISELECT')
                    .map((item) => (
                      <div key={item.id}>{renderInputField(item)}</div>
                    ))}
                  <div className="grid gap-4 lg:grid-cols-2">
                    {additionalMetadataFields
                      .filter((item) => item.dataType !== 'MULTISELECT')
                      .map((item) => renderInputField(item))}
                  </div>
                </div>
              </SectionCard>
            ) : null}

            <div id="publishing-settings">
              <SectionCard title="Publishing Settings">
                <div className="flex flex-col gap-4">
                  <RadioGroup
                    name="accessType"
                    title="Access type"
                    requiredIndicator
                    variant="card"
                    value={formData.isPublic ? 'PUBLIC' : 'RESTRICTED'}
                    onChange={(selected) => {
                      handleChange('accessType', selected);
                      handleChange('isPublic', selected === 'PUBLIC');
                    }}
                  >
                    <RadioItem
                      value="PUBLIC"
                      helpText="Anyone can browse and download"
                    >
                      Open Access
                    </RadioItem>
                    <RadioItem
                      value="RESTRICTED"
                      disabled
                      helpText="Requires approval to access"
                      title="Coming Soon"
                    >
                      Restricted Access
                    </RadioItem>
                  </RadioGroup>
                  <Select
                    name="license"
                    requiredIndicator
                    options={licenses}
                    label="License"
                    placeholder="Select a license"
                    value={formData.license ? formData.license : ''}
                    helpText="CC BY 4.0 is recommended for open government data."
                    error={licenseError}
                    onChange={(value) => {
                      handleChange('license', value);
                      handleSave(formDataRef.current);
                    }}
                  />
                </div>
              </SectionCard>
            </div>

            {getDatasetMetadata.data?.datasets?.[0]?.datasetType ===
            'PROMPT' ? (
              <div id="prompt-metadata">
                <SectionCard
                  title="Prompt Dataset Metadata"
                  description="Additional metadata specific to prompt datasets for AI/ML use cases."
                >
                  <div className="flex flex-col gap-6">
                    <Combobox
                      variant="bright"
                      name="taskType"
                      label="Task Type"
                      required
                      requiredIndicator
                      displaySelected
                      error={taskTypeError}
                      list={enumValues(PromptTaskType).map((name) => ({
                        label: name
                          .replace(/_/g, ' ')
                          .replace(/\b\w/g, (c: string) => c.toUpperCase()),
                        value: name,
                      }))}
                      selectedValue={
                        promptMetadataState.taskType
                          ? [
                              {
                                label: promptMetadataState.taskType
                                  .replace(/_/g, ' ')
                                  .replace(/\b\w/g, (c: string) =>
                                    c.toUpperCase()
                                  ),
                                value: promptMetadataState.taskType,
                              },
                            ]
                          : []
                      }
                      onChange={(value) => {
                        const selectedValue = Array.isArray(value)
                          ? value[0]?.value
                          : value;
                        savePromptMetadata({ taskType: selectedValue });
                      }}
                    />
                    <Combobox
                      variant="bright"
                      name="domain"
                      label="Domain"
                      required
                      requiredIndicator
                      displaySelected
                      error={domainError}
                      list={enumValues(PromptDomain).map((name) => ({
                        label: name
                          .replace(/_/g, ' ')
                          .replace(/\b\w/g, (c: string) => c.toUpperCase()),
                        value: name,
                      }))}
                      selectedValue={
                        promptMetadataState.domain
                          ? [
                              {
                                label: promptMetadataState.domain
                                  .replace(/_/g, ' ')
                                  .replace(/\b\w/g, (c: string) =>
                                    c.toUpperCase()
                                  ),
                                value: promptMetadataState.domain,
                              },
                            ]
                          : []
                      }
                      onChange={(value) => {
                        const selectedValue = Array.isArray(value)
                          ? value[0]?.value
                          : value;
                        savePromptMetadata({ domain: selectedValue });
                      }}
                    />
                    <Combobox
                      variant="bright"
                      name="targetLanguages"
                      label="Target Languages"
                      requiredIndicator
                      displaySelected
                      required
                      error={targetLanguagesError}
                      creatable
                      list={enumValues(TargetLanguage).map((name) => ({
                        label: name
                          .replace(/_/g, ' ')
                          .replace(/\b\w/g, (c: string) => c.toUpperCase()),
                        value: name,
                      }))}
                      selectedValue={
                        promptMetadataState.targetLanguages?.map(
                          (lang: string) => ({
                            label: lang
                              .replace(/_/g, ' ')
                              .replace(/\b\w/g, (c: string) => c.toUpperCase()),
                            value: lang,
                          })
                        ) || []
                      }
                      onChange={(value) => {
                        const languages = Array.isArray(value)
                          ? value.map((v) => v.value)
                          : [];
                        savePromptMetadata({ targetLanguages: languages });
                      }}
                    />
                    <Combobox
                      variant="bright"
                      name="targetModelTypes"
                      label="Target Model Types"
                      requiredIndicator
                      displaySelected
                      required
                      creatable
                      error={targetModelTypesError}
                      list={enumValues(TargetModelType).map((name) => ({
                        label: name
                          .replace(/_/g, ' ')
                          .replace(/\b\w/g, (c: string) => c.toUpperCase()),
                        value: name,
                      }))}
                      selectedValue={
                        promptMetadataState.targetModelTypes?.map(
                          (model: string) => ({
                            label: model
                              .replace(/_/g, ' ')
                              .replace(/\b\w/g, (c: string) => c.toUpperCase()),
                            value: model,
                          })
                        ) || []
                      }
                      onChange={(value) => {
                        const models = Array.isArray(value)
                          ? value.map((v) => v.value)
                          : [];
                        savePromptMetadata({ targetModelTypes: models });
                      }}
                    />
                  </div>
                </SectionCard>
              </div>
            ) : null}
          </div>
      ) : (
        <DatasetLoading />
      )}
    </>
  );
}
