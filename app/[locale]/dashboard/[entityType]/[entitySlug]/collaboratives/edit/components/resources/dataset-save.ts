/**
 * Saves a new dataset from the Resources drawer: create, fill, connect, publish.
 * What already worked is remembered, so Retry carries on from the failed call.
 */
import {
  runSaveSteps,
  type FinishedSteps,
  type SaveStep,
} from './save-steps.ts';

export interface DatasetApi<Details, Upload> {
  create: () => Promise<string>;
  saveTitle: (datasetId: string, title: string) => Promise<void>;
  saveDetails: (datasetId: string, details: Details) => Promise<void>;
  /** Uploads one file and returns the id of the stored file. */
  uploadFile: (datasetId: string, file: Upload) => Promise<string>;
  deleteFile: (storedFileId: string) => Promise<void>;
  connect: (datasetId: string) => Promise<void>;
  publish: (datasetId: string) => Promise<void>;
}

export interface DatasetValues<Details, Upload> {
  title: string;
  details: Details;
  /** The key tells files apart, so a file is never uploaded twice. */
  files: Array<{ key: string; file: Upload }>;
}

/** What one open drawer has saved so far. */
export interface DatasetProgress {
  finished: FinishedSteps;
  datasetId: string | null;
  /** File key to stored file id. */
  uploaded: Map<string, string>;
  /** True from the first try to connect: a call that timed out may have worked. */
  mayBeConnected: boolean;
}

/** Pass the id of an imported dataset to fill that one and not create another. */
export function startDatasetProgress(
  importedId: string | null = null
): DatasetProgress {
  return {
    finished: new Map(importedId ? [['create', '']] : []),
    datasetId: importedId,
    uploaded: new Map(),
    mayBeConnected: false,
  };
}

/** The draft to delete when the drawer closes, or null when it must be kept. */
export function draftToDiscard(progress: DatasetProgress): string | null {
  return progress.mayBeConnected ? null : progress.datasetId;
}

export async function saveAndPublishDataset<Details, Upload>(
  values: DatasetValues<Details, Upload>,
  api: DatasetApi<Details, Upload>,
  progress: DatasetProgress
): Promise<void> {
  const savedId = (): string => {
    if (!progress.datasetId) throw new Error('Unable to create dataset');
    return progress.datasetId;
  };
  const kept = new Set(values.files.map(({ key }) => key));

  const removals: SaveStep[] = [...progress.uploaded]
    .filter(([key]) => !kept.has(key))
    .map(([key, storedFileId]) => ({
      name: `remove ${storedFileId}`,
      run: async () => {
        await api.deleteFile(storedFileId);
        progress.uploaded.delete(key);
        progress.finished.delete(`upload ${key}`);
      },
    }));

  // One call per file: the backend keeps the files before a refused one, so
  // sending them together again would store those twice.
  const uploads: SaveStep[] = values.files.map(({ key, file }) => ({
    name: `upload ${key}`,
    run: async () => {
      progress.uploaded.set(key, await api.uploadFile(savedId(), file));
    },
  }));

  await runSaveSteps(
    [
      {
        name: 'create',
        run: async () => {
          progress.datasetId = await api.create();
        },
      },
      {
        name: 'title',
        input: values.title,
        run: () => api.saveTitle(savedId(), values.title),
      },
      {
        name: 'details',
        input: JSON.stringify(values.details),
        run: () => api.saveDetails(savedId(), values.details),
      },
      ...removals,
      ...uploads,
      {
        name: 'connect',
        run: () => {
          progress.mayBeConnected = true;
          return api.connect(savedId());
        },
      },
      { name: 'publish', run: () => api.publish(savedId()) },
    ],
    progress.finished
  );
}

/** Publishing needs tags and a file on top of the fields every dataset needs. */
export function missingToPublish(
  tagCount: number,
  fileCount: number
): { tags?: string; files?: string } {
  return {
    ...(tagCount === 0 && { tags: 'Tags are required' }),
    ...(fileCount === 0 && {
      files: 'Add at least one file, or import a dataset.',
    }),
  };
}

function isBlank(value: unknown): boolean {
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return value === null || value === undefined;
}

/** Puts imported values into the fields still empty. Typed text always wins. */
export function fillBlanks<Form extends object>(
  typed: Form,
  imported: Form
): Form {
  const filled = { ...typed };
  for (const key in filled) {
    if (isBlank(filled[key])) filled[key] = imported[key];
  }
  return filled;
}
