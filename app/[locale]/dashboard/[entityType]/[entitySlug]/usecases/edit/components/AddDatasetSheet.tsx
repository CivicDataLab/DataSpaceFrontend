'use client';

import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/app/[locale]/dashboard/[entityType]/[entitySlug]/collaboratives/edit/collaborative-summary';
import {
  draftToDiscard,
  fillBlanks,
  missingToPublish,
  saveAndPublishDataset,
  startDatasetProgress,
} from '@/app/[locale]/dashboard/[entityType]/[entitySlug]/collaboratives/edit/components/resources/dataset-save';
import { ResourceSheet } from '@/app/[locale]/dashboard/[entityType]/[entitySlug]/collaboratives/edit/components/resources/ResourceSheet';
import { DatasetEditStatusProvider } from '@/app/[locale]/dashboard/[entityType]/[entitySlug]/dataset/[id]/edit/context';
import { PublicPlatformImport } from '@/app/[locale]/dashboard/[entityType]/[entitySlug]/dataset/[id]/edit/resources/components/PublicPlatformImport';
import {
  createResourceFilesDoc,
  updateResourceList,
} from '@/app/[locale]/dashboard/[entityType]/[entitySlug]/dataset/[id]/edit/resources/components/query';
import {
  RESOURCE_FILE_ACCEPT,
  RESOURCE_FILE_TYPES,
} from '@/app/[locale]/dashboard/[entityType]/[entitySlug]/dataset/[id]/edit/resources/components/ResourceDropzone';
import { focusFirstError } from '@/app/[locale]/dashboard/[entityType]/[entitySlug]/provider-flow/step-content';
import { graphql } from '@/gql';
import {
  DatasetAccessType,
  DatasetLicense,
  DatasetType,
  type UpdateMetadataInput,
} from '@/gql/generated/graphql';
import { useDatasetLicenses } from '@/hooks/useDatasetLicenses';
import { IconFileSpreadsheet, IconWorld, IconX } from '@tabler/icons-react';
import {
  Button,
  Combobox,
  DropZone,
  FileCard,
  Icon,
  IconButton,
  InlineMessage,
  RadioGroup,
  RadioItem,
  SectionCard,
  Select,
  Sheet,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextField,
  toast,
} from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { Icons } from '@/components/icons';

const MAX_RESOURCE_BYTES = 50 * 1024 * 1024;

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

const createDatasetMutation = graphql(`
  mutation UseCaseWizardCreateDataset($createInput: CreateDatasetInput) {
    addDataset(createInput: $createInput) {
      success
      errors {
        fieldErrors {
          messages
        }
      }
      data {
        id
      }
    }
  }
`);

const assignUseCaseDatasetsDoc = graphql(`
  mutation assignUseCaseWizardDatasets(
    $useCaseId: String!
    $datasetIds: [UUID!]!
  ) {
    updateUsecaseDatasets(useCaseId: $useCaseId, datasetIds: $datasetIds) {
      ... on TypeUseCase {
        id
        datasets {
          id
          title
        }
      }
    }
  }
`);

const deleteDatasetMutationDoc = graphql(`
  mutation deleteDatasetMutation($datasetId: UUID!) {
    deleteDataset(datasetId: $datasetId)
  }
`);

const importedDatasetDoc = graphql(`
  query ImportedDatasetForDrawer($id: UUID!) {
    datasets(filters: { id: $id }) {
      id
      title
      description
      accessType
      license
      sectors {
        id
        name
      }
      tags {
        id
        value
      }
      resources {
        id
        name
      }
    }
  }
`);

const publishDatasetDoc = graphql(`
  mutation PublishDatasetFromDrawer($datasetId: UUID!) {
    publishDataset(datasetId: $datasetId) {
      ... on TypeDataset {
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

interface DatasetSectorOption {
  label: string;
  value: string;
}

interface DatasetDraft {
  name: string;
  description: string;
  sectors: DatasetSectorOption[];
  tags: DatasetSectorOption[];
  accessType: DatasetAccessType | '';
  license: DatasetLicense | '';
}

interface FieldErrors {
  name?: string;
  description?: string;
  sector?: string;
  accessType?: string;
  license?: string;
  tags?: string;
  files?: string;
}

interface ImportedFile {
  id: string;
  name: string;
}

type UploadTab = 'upload' | 'platform';

const emptyDraft: DatasetDraft = {
  name: '',
  description: '',
  sectors: [],
  tags: [],
  accessType: '',
  license: '',
};

export interface AddDatasetSheetProps {
  open: boolean;
  onClose: () => void;
  useCaseId?: string;
  ownerArgs: Record<string, string>;
  sectors: DatasetSectorOption[];
  connectedDatasetIds: string[];
  onAdded: () => void;
  onBusy?: (busy: boolean) => void;
  /** Connects the dataset when `publishOnSave` is set. */
  onConnect?: (datasetId: string) => Promise<void>;
  intro?: string;
  successMessage?: string;
  descriptionPlaceholder?: string;
  /**
   * Also asks for a file and tags, keeps a platform import in the drawer, and
   * publishes the dataset once it is connected.
   */
  publishOnSave?: boolean;
  /** With `publishOnSave`: takes the place of publishing, e.g. submit for review. */
  onPublish?: (datasetId: string) => Promise<void>;
  /** Tags to choose from when `publishOnSave` is set. */
  tags?: DatasetSectorOption[];
}

// The options come from the backend's DatasetLicense enum, so any selected
// value is a valid license.
function isLicense(value: string): value is DatasetLicense {
  return value !== '';
}

function isAccess(value: string): value is DatasetAccessType {
  return (
    value === DatasetAccessType.Public || value === DatasetAccessType.Restricted
  );
}

function isUploadTab(value: string): value is UploadTab {
  return value === 'upload' || value === 'platform';
}

function selectMenuIsOpen(): boolean {
  return Array.from(
    document.querySelectorAll(
      '[class*="Select-module_Popover__"], [class*="Combobox-module_Popover__"]'
    )
  ).some((node) => node instanceof HTMLElement && !node.hidden);
}

function selectedSectors(
  value: DatasetSectorOption[] | string
): DatasetSectorOption[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is DatasetSectorOption =>
      typeof item === 'object' &&
      item !== null &&
      typeof item.label === 'string' &&
      typeof item.value === 'string'
  );
}

function fieldErrors(form: DatasetDraft): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.name.trim()) errors.name = 'Dataset name is required';
  if (!form.description.trim()) errors.description = 'Description is required';
  if (form.sectors.length === 0) {
    errors.sector = 'Sector is required';
  }
  if (!isAccess(form.accessType)) {
    errors.accessType = 'Access type is required';
  }
  if (!isLicense(form.license)) errors.license = 'License is required';
  return errors;
}

function hasFieldErrors(errors: FieldErrors): boolean {
  return Object.values(errors).some((message) => Boolean(message));
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function fileKey(files: File[]): string {
  return files
    .map((file) => `${file.name}:${file.size}:${file.lastModified}`)
    .join('|');
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string' &&
    error.message.trim()
  ) {
    return error.message.trim();
  }
  return fallback;
}

function metadataErrorMessage(
  errors:
    | {
        fieldErrors?: Array<{ messages: Array<string> }> | null;
        nonFieldErrors?: Array<string> | null;
      }
    | null
    | undefined
): string {
  return (
    errors?.fieldErrors?.[0]?.messages[0] ??
    errors?.nonFieldErrors?.[0] ??
    'Unable to save dataset details.'
  );
}

async function createDataset(
  ownerArgs: Record<string, string>
): Promise<string> {
  const { addDataset } = await GraphQL(createDatasetMutation, ownerArgs, {
    createInput: { datasetType: DatasetType.Data },
  });
  const newId = addDataset.data?.id;
  if (!addDataset.success || !newId) {
    throw new Error(
      addDataset.errors?.fieldErrors?.[0]?.messages[0] ??
        'Unable to create dataset'
    );
  }
  return String(newId);
}

async function saveDatasetTitle(
  ownerArgs: Record<string, string>,
  datasetId: string,
  title: string
): Promise<void> {
  const { updateDataset } = await GraphQL(
    updateDatasetTitleMutationDoc,
    ownerArgs,
    { updateDatasetInput: { dataset: datasetId, title } }
  );
  if (updateDataset.__typename !== 'TypeDataset') {
    throw new Error(
      updateDataset.messages[0]?.message ?? 'Unable to save the dataset name.'
    );
  }
}

async function saveDatasetDetails(
  ownerArgs: Record<string, string>,
  datasetId: string,
  details: Omit<UpdateMetadataInput, 'dataset' | 'metadata'>
): Promise<void> {
  const { addUpdateDatasetMetadata } = await GraphQL(
    updateMetadataMutationDoc,
    ownerArgs,
    { UpdateMetadataInput: { dataset: datasetId, ...details, metadata: [] } }
  );
  if (!addUpdateDatasetMetadata.success) {
    throw new Error(metadataErrorMessage(addUpdateDatasetMetadata.errors));
  }
}

async function publishDataset(
  ownerArgs: Record<string, string>,
  datasetId: string
): Promise<void> {
  const { publishDataset: result } = await GraphQL(
    publishDatasetDoc,
    ownerArgs,
    { datasetId }
  );
  if (!('id' in result)) {
    throw new Error(
      result.messages[0]?.message ?? 'Unable to publish the dataset.'
    );
  }
}

export function AddDatasetSheet({
  open,
  onClose,
  useCaseId,
  ownerArgs,
  sectors,
  connectedDatasetIds,
  onAdded,
  onBusy,
  onConnect,
  intro = 'Create the essential dataset information and connect it to this Use Case.',
  successMessage = 'Dataset created and added to this Use Case',
  descriptionPlaceholder = 'Briefly describe what this dataset contains and how it relates to this Use Case.',
  publishOnSave = false,
  onPublish,
  tags = [],
}: AddDatasetSheetProps): React.ReactElement {
  const { licenses } = useDatasetLicenses();
  const [form, setForm] = useState<DatasetDraft>(emptyDraft);
  const [files, setFiles] = useState<File[]>([]);
  const [tab, setTab] = useState<UploadTab>('upload');
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const createdIdRef = useRef<string | null>(null);
  const connectedRef = useRef(false);
  const uploadedKeyRef = useRef('');
  // Used only with publishOnSave.
  const [importing, setImporting] = useState(false);
  // Null until a dataset was imported from a public platform.
  const [imported, setImported] = useState<ImportedFile[] | null>(null);
  const [failed, setFailed] = useState(false);
  const progressRef = useRef(startDatasetProgress());
  const fieldsRef = useRef<HTMLDivElement>(null);
  const busy = saving || importing;
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) {
      setForm(emptyDraft);
      setFiles([]);
      setTab('upload');
      setShowErrors(false);
      setImported(null);
      setFailed(false);
    }
  }

  useEffect(() => {
    if (open) return;
    uploadedKeyRef.current = '';
    connectedRef.current = false;
    progressRef.current = startDatasetProgress();
  }, [open]);

  useEffect(() => {
    onBusy?.(busy);
    return () => onBusy?.(false);
  }, [onBusy, busy]);

  const importedFiles = imported ?? [];
  const fileCount = files.length + importedFiles.length;
  const allErrors: FieldErrors = {
    ...fieldErrors(form),
    ...(publishOnSave && missingToPublish(form.tags.length, fileCount)),
  };
  const errors = showErrors ? allErrors : {};

  const deleteDraft = async (datasetId: string): Promise<void> => {
    try {
      await GraphQL(deleteDatasetMutationDoc, ownerArgs, { datasetId });
    } catch (error: unknown) {
      toast(
        getErrorMessage(
          error,
          'The dataset was created but could not be removed.'
        )
      );
    }
  };

  const discardUnassignedDraft = async (): Promise<void> => {
    const datasetId = createdIdRef.current;
    createdIdRef.current = null;
    uploadedKeyRef.current = '';
    if (!datasetId || connectedRef.current) return;
    await deleteDraft(datasetId);
  };

  const handleClose = (): void => {
    if (busy) return;
    if (publishOnSave) {
      const draftId = draftToDiscard(progressRef.current);
      if (draftId) void deleteDraft(draftId);
      if (progressRef.current.mayBeConnected) {
        toast('The dataset was kept. You can finish it from Datasets.');
      }
    } else if (!connectedRef.current) {
      void discardUnassignedDraft();
    }
    onClose();
  };

  const handleDrop = (_dropped: File[], accepted: File[]): void => {
    const incoming = accepted.length > 0 ? accepted : _dropped;
    if (incoming.length === 0) return;

    const allowed = new Set<string>(RESOURCE_FILE_TYPES);
    const oversized = incoming.filter((file) => file.size > MAX_RESOURCE_BYTES);
    const unsupported = incoming.filter((file) => {
      const extension = file.name.split('.').pop()?.toUpperCase() ?? '';
      return !allowed.has(extension);
    });
    if (oversized.length > 0) {
      toast('Maximum file size limit: 50MB');
    }
    if (unsupported.length > 0) {
      toast('That file type is not supported.');
    }

    const next = incoming.filter((file) => {
      const extension = file.name.split('.').pop()?.toUpperCase() ?? '';
      return file.size <= MAX_RESOURCE_BYTES && allowed.has(extension);
    });
    if (next.length === 0) return;

    setFiles((current) => {
      const seen = new Set(current.map((file) => fileKey([file])));
      const added = next.filter((file) => !seen.has(fileKey([file])));
      return [...current, ...added];
    });
  };

  const handleSave = async (): Promise<void> => {
    const nextErrors = fieldErrors(form);
    if (hasFieldErrors(nextErrors)) {
      setShowErrors(true);
      return;
    }
    if (!isLicense(form.license) || !isAccess(form.accessType)) return;

    setSaving(true);
    try {
      const datasetId =
        createdIdRef.current ?? (await createDataset(ownerArgs));
      createdIdRef.current = datasetId;
      await saveDatasetTitle(ownerArgs, datasetId, form.name.trim());
      await saveDatasetDetails(ownerArgs, datasetId, {
        description: form.description.trim(),
        sectors: form.sectors.map((sector) => sector.value),
        license: form.license,
        accessType: form.accessType,
      });

      const currentFileKey = fileKey(files);
      if (currentFileKey && uploadedKeyRef.current !== currentFileKey) {
        await GraphQL(createResourceFilesDoc, ownerArgs, {
          fileResourceInput: {
            dataset: datasetId,
            files,
          },
        });
        uploadedKeyRef.current = currentFileKey;
      }

      if (useCaseId) {
        const assigned = await GraphQL(assignUseCaseDatasetsDoc, ownerArgs, {
          useCaseId,
          datasetIds: Array.from(new Set([...connectedDatasetIds, datasetId])),
        });
        if (
          !('id' in assigned.updateUsecaseDatasets) ||
          !assigned.updateUsecaseDatasets.id
        ) {
          toast('Unable to connect the dataset to this Use Case.');
          return;
        }
      } else {
        toast('Unable to connect the dataset.');
        return;
      }

      connectedRef.current = true;
      createdIdRef.current = null;
      toast(successMessage);
      onAdded();
      onClose();
    } catch (error: unknown) {
      toast(getErrorMessage(error, 'Unable to create the dataset right now.'));
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (): Promise<void> => {
    if (hasFieldErrors(allErrors)) {
      setShowErrors(true);
      // Wait one tick so React has rendered the messages before we look.
      window.setTimeout(() => focusFirstError(fieldsRef.current));
      return;
    }
    if (!isLicense(form.license) || !isAccess(form.accessType)) return;

    setSaving(true);
    try {
      await saveAndPublishDataset(
        {
          title: form.name.trim(),
          details: {
            description: form.description.trim(),
            sectors: form.sectors.map((sector) => sector.value),
            tags: form.tags.map((tag) => tag.label),
            license: form.license,
            accessType: form.accessType,
          },
          files: files.map((file) => ({ key: fileKey([file]), file })),
        },
        {
          create: () => createDataset(ownerArgs),
          saveTitle: (id, title) => saveDatasetTitle(ownerArgs, id, title),
          saveDetails: (id, details) =>
            saveDatasetDetails(ownerArgs, id, details),
          uploadFile: async (dataset, file) => {
            const { createFileResources } = await GraphQL(
              createResourceFilesDoc,
              ownerArgs,
              { fileResourceInput: { dataset, files: [file] } }
            );
            const stored = createFileResources[0];
            if (!stored) throw new Error(`${file.name} could not be uploaded.`);
            return String(stored.id);
          },
          deleteFile: async (resourceId) => {
            await GraphQL(updateResourceList, ownerArgs, { resourceId });
          },
          connect: async (id) => {
            if (!onConnect) throw new Error('Unable to connect the dataset.');
            await onConnect(id);
            onAdded();
          },
          publish: (id) =>
            onPublish ? onPublish(id) : publishDataset(ownerArgs, id),
        },
        progressRef.current
      );
      toast(successMessage);
      onAdded();
      onClose();
    } catch (error: unknown) {
      setFailed(true);
      toast(errorMessage(error, 'Unable to publish the dataset right now.'));
    } finally {
      setSaving(false);
    }
  };

  const handleImported = async (datasetId: string): Promise<void> => {
    progressRef.current = startDatasetProgress(datasetId);
    // An import always stores one file: the link to the dataset it came from.
    let stored: ImportedFile[] = [
      { id: datasetId, name: 'Imported dataset link' },
    ];
    try {
      const { datasets } = await GraphQL(importedDatasetDoc, ownerArgs, {
        id: datasetId,
      });
      const dataset = datasets[0];
      if (!dataset) throw new Error('The imported dataset was not found.');
      stored = dataset.resources.map(({ id, name }) => ({ id, name }));
      setForm((current) =>
        fillBlanks(current, {
          name: dataset.title,
          description: dataset.description ?? '',
          sectors: dataset.sectors.map(({ id, name }) => ({
            label: name,
            value: id,
          })),
          tags: dataset.tags.map(({ value }) => ({ label: value, value })),
          accessType: isAccess(dataset.accessType) ? dataset.accessType : '',
          license: isLicense(dataset.license) ? dataset.license : '',
        })
      );
    } catch {
      toast('The dataset was imported. Fill in its details to finish.');
    }
    setImported(stored);
    setTab('upload');
  };

  const fields = (
    <div className="flex flex-col gap-4">
      <Tabs
        value={tab}
        onValueChange={(next) => {
          if (isUploadTab(next)) setTab(next);
        }}
      >
        <TabList boxed>
          <Tab value="upload" icon={IconFileSpreadsheet}>
            File Upload
          </Tab>
          <Tab value="platform" icon={IconWorld}>
            Public Platform
          </Tab>
        </TabList>
        <TabPanel
          value="upload"
          forceMount
          style={tab === 'upload' ? undefined : { display: 'none' }}
        >
          <div className="flex flex-col gap-4 pt-4">
            <SectionCard title="Upload Dataset File">
              <DropZone
                accept={RESOURCE_FILE_ACCEPT}
                name="dataset_files"
                label="Upload dataset file"
                labelHidden
                allowMultiple
                disabled={saving}
                onDrop={handleDrop}
              >
                <div className="flex flex-col items-center gap-3 bg-baseGraySlateSolid2 py-8">
                  <Icon source={Icons.dropzone} size={36} color="subdued" />
                  <Text fontWeight="medium">
                    Drag and drop files here, or click to browse.
                  </Text>
                  <div className="flex flex-col items-center gap-2">
                    <Text variant="bodySm" color="subdued">
                      Supported file types:
                    </Text>
                    <div className="flex flex-wrap justify-center gap-2">
                      {RESOURCE_FILE_TYPES.map((type) => (
                        <span
                          key={type}
                          className="text-black rounded-full border-1 border-solid border-baseGraySlateSolid8 bg-baseGraySlateSolid3 px-2 text-75"
                        >
                          {type}
                        </span>
                      ))}
                    </div>
                  </div>
                  <Button
                    kind="secondary"
                    className="rounded-2 border-1 border-solid border-baseGraySlateSolid8 bg-white text-[var(--base-default)]"
                  >
                    Browse File
                  </Button>
                  <Text variant="bodySm" color="subdued">
                    Maximum file size limit: 50MB
                  </Text>
                </div>
              </DropZone>
            </SectionCard>
            <SectionCard title={`Uploaded Files (${fileCount})`}>
              {fileCount === 0 ? (
                <Text
                  variant="bodySm"
                  color="subdued"
                  alignment="center"
                  as="p"
                >
                  No files uploaded yet.
                </Text>
              ) : (
                <div className="flex flex-col gap-3">
                  {importedFiles.map((file) => (
                    <FileCard
                      key={file.id}
                      name={file.name}
                      format="LINK"
                      size="—"
                      uploadedAt="—"
                    />
                  ))}
                  {files.map((file) => {
                    const extension =
                      file.name.split('.').pop()?.toUpperCase() || 'FILE';
                    return (
                      <FileCard
                        key={fileKey([file])}
                        name={file.name.replace(/\.[^/.]+$/, '')}
                        format={extension}
                        size={formatFileSize(file.size)}
                        uploadedAt="—"
                        originalName={file.name}
                        status="ready"
                        onDelete={() => {
                          setFiles((current) =>
                            current.filter(
                              (item) => fileKey([item]) !== fileKey([file])
                            )
                          );
                        }}
                      />
                    );
                  })}
                </div>
              )}
            </SectionCard>
          </div>
        </TabPanel>
        <TabPanel
          value="platform"
          forceMount
          style={tab === 'platform' ? undefined : { display: 'none' }}
        >
          <div className="pt-4">
            {!publishOnSave ? (
              <DatasetEditStatusProvider>
                <PublicPlatformImport />
              </DatasetEditStatusProvider>
            ) : saving || failed || imported ? (
              <Text as="p" color="subdued">
                Finish this dataset first, or close the drawer to import another
                one.
              </Text>
            ) : (
              <DatasetEditStatusProvider>
                <PublicPlatformImport
                  onImported={handleImported}
                  onBusy={setImporting}
                />
              </DatasetEditStatusProvider>
            )}
          </div>
        </TabPanel>
      </Tabs>

      <div ref={fieldsRef} className="contents">
        {errors.files ? (
          <div id="dataset-files" tabIndex={-1}>
            <InlineMessage message={errors.files} fieldID="dataset-files" />
          </div>
        ) : null}

        <SectionCard title="Dataset Details">
          <div className="flex flex-col gap-4">
            <TextField
              name="datasetName"
              label="Dataset Name"
              requiredIndicator
              value={form.name}
              placeholder="e.g. Maternal Health Indicator Dataset"
              error={errors.name}
              onChange={(value) =>
                setForm((current) => ({ ...current, name: value }))
              }
            />
            <TextField
              name="description"
              label="Description"
              requiredIndicator
              multiline={4}
              value={form.description}
              placeholder={descriptionPlaceholder}
              error={errors.description}
              onChange={(value) =>
                setForm((current) => ({ ...current, description: value }))
              }
            />
            <Combobox
              // The list is read once, so a new one needs a new field.
              key={`sectors-${sectors.length}`}
              variant="bright"
              displaySelected
              name="sectors"
              label="Sector"
              requiredIndicator
              list={sectors}
              selectedValue={form.sectors}
              error={errors.sector}
              onChange={(value) =>
                setForm((current) => ({
                  ...current,
                  sectors: selectedSectors(value),
                }))
              }
            />
            {publishOnSave ? (
              <Combobox
                // The list is read once, so a new one needs a new field.
                key={`tags-${tags.length}`}
                variant="bright"
                displaySelected
                creatable
                name="tags"
                label="Tags"
                requiredIndicator
                list={tags}
                selectedValue={form.tags}
                error={errors.tags}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    tags: selectedSectors(value),
                  }))
                }
              />
            ) : null}
          </div>
        </SectionCard>

        <SectionCard title="License & Access">
          <div className="flex flex-col gap-4">
            <RadioGroup
              name="accessType"
              title="Access Type"
              requiredIndicator
              variant="card"
              value={form.accessType}
              error={errors.accessType}
              onChange={(selected) => {
                if (!isAccess(selected)) return;
                setForm((current) => ({
                  ...current,
                  accessType: selected,
                }));
              }}
            >
              <div
                className={
                  publishOnSave
                    ? 'flex flex-col gap-4 sm:flex-row'
                    : 'flex flex-row gap-4'
                }
              >
                <RadioItem
                  value={DatasetAccessType.Public}
                  helpText="Anyone can browse and download"
                  className="flex-1"
                >
                  Open Access
                </RadioItem>
                <RadioItem
                  className="flex-1"
                  value={DatasetAccessType.Restricted}
                  helpText="Requires approval to access"
                  disabled
                  title="Coming Soon"
                >
                  Restricted Access
                </RadioItem>
              </div>
            </RadioGroup>
            <Select
              name="license"
              label="License"
              requiredIndicator
              placeholder="Select a license..."
              options={licenses}
              value={form.license}
              error={errors.license}
              onChange={(value) => {
                if (!isLicense(value)) return;
                setForm((current) => ({ ...current, license: value }));
              }}
            />
          </div>
        </SectionCard>
      </div>
    </div>
  );

  if (publishOnSave) {
    return (
      <ResourceSheet
        open={open}
        onClose={handleClose}
        title="Add Dataset"
        intro={intro}
        busy={busy}
        // onPublish is only given to someone whose dataset needs a review.
        submitLabel={
          failed
            ? 'Retry'
            : onPublish
              ? 'Submit for review'
              : 'Create & Add Dataset'
        }
        onSubmit={() => {
          void handlePublish();
        }}
      >
        {fields}
      </ResourceSheet>
    );
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          if (selectMenuIsOpen()) return;
          handleClose();
        }
      }}
    >
      <Sheet.Content
        side="right"
        size="wide"
        title="Add Dataset"
        className="flex !h-[100svh] !max-h-[100svh] flex-col !overflow-hidden p-0"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b-1 border-solid border-baseGraySlateSolid6 px-6 pb-4 pt-6">
          <div className="min-w-0">
            <Text
              variant="headingLg"
              as="h2"
              className="text-[var(--blue-primary-color)] "
            >
              Add Dataset
            </Text>
            <Text variant="bodySm" color="subdued">
              {intro}
            </Text>
          </div>
          <IconButton
            size="slim"
            icon={IconX}
            onClick={handleClose}
            disabled={saving}
          >
            Close
          </IconButton>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          {fields}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t-1 border-solid border-baseGraySlateSolid6 px-6 py-4">
          <Button kind="tertiary" onClick={handleClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            kind="primary"
            className="rounded-2 bg-[var(--blue-primary-color)] text-white hover:bg-[var(--blue-primary-text)]"
            onClick={() => {
              void handleSave();
            }}
            loading={saving}
          >
            Create & Add Dataset
          </Button>
        </div>
      </Sheet.Content>
    </Sheet>
  );
}
