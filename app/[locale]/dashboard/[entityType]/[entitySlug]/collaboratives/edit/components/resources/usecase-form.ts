import type { UseCaseContentDocument } from '../../../../usecases/edit/content-document';
import { fileKey, fileProblem } from './file-check.ts';
import type { SaveSession } from './resource-save';
import type { SaveStep } from './save-steps';

export interface Option {
  label: string;
  value: string;
}

export interface UseCaseForm {
  thumbnail: File | null;
  title: string;
  /** Rich text as HTML, empty when there is no text in it. */
  content: string;
  sectors: Option[];
  sdgs: Option[];
  datasets: Option[];
}

export type UseCaseErrors = Partial<Record<keyof UseCaseForm, string>>;

/** Same rule as the thumbnail in the Use Case editor. */
export const THUMBNAIL_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
export const THUMBNAIL_MAX_MEGABYTES = 20;

/** Everything the backend asks for before it publishes a use case. */
export function getUseCaseErrors(form: UseCaseForm): UseCaseErrors {
  const errors: UseCaseErrors = {};
  const problem = form.thumbnail
    ? fileProblem(form.thumbnail, THUMBNAIL_EXTENSIONS, THUMBNAIL_MAX_MEGABYTES)
    : 'Upload a thumbnail image.';
  if (problem) errors.thumbnail = problem;
  if (!form.title.trim()) errors.title = 'Enter a use case title.';
  if (!form.content) errors.content = 'Add the content.';
  if (form.sectors.length === 0) {
    errors.sectors = 'Select at least one sector.';
  }
  if (form.sdgs.length === 0) errors.sdgs = 'Select at least one SDG goal.';
  if (form.datasets.length === 0) {
    errors.datasets = 'Connect at least one dataset.';
  }
  return errors;
}

/** The content as the one text block of a use case document. */
export function getUseCaseContent(html: string): UseCaseContentDocument {
  return {
    version: 1,
    subtitle: '',
    // A fixed id: a new one each time would make Retry save the text again.
    blocks: [{ id: 'block_content', type: 'text', html }],
  };
}

export interface UseCaseValues {
  title: string;
  summary: string;
  thumbnail: File;
  sectors: string[];
  sdgs: string[];
  datasets: string[];
}

interface UseCaseCalls {
  create: () => Promise<string>;
  saveDetails: (
    id: string,
    details: Pick<UseCaseValues, 'title' | 'summary' | 'thumbnail'>
  ) => Promise<void>;
  classify: (
    id: string,
    groups: Pick<UseCaseValues, 'sectors' | 'sdgs'>
  ) => Promise<void>;
  setDatasets: (id: string, datasets: string[]) => Promise<void>;
  connect: (id: string) => Promise<void>;
  publish: (id: string) => Promise<void>;
}

/** Save order for a use case: create, fill, connect, publish. */
export function getUseCaseSteps(
  session: SaveSession,
  values: UseCaseValues,
  calls: UseCaseCalls
): SaveStep[] {
  const { title, summary, thumbnail, sectors, sdgs, datasets } = values;
  return [
    {
      name: 'create',
      run: async () => {
        session.id = await calls.create();
      },
    },
    {
      name: 'details',
      input: JSON.stringify([title, summary, fileKey(thumbnail)]),
      run: () => calls.saveDetails(session.id, { title, summary, thumbnail }),
    },
    {
      name: 'classify',
      input: JSON.stringify([sectors, sdgs]),
      run: () => calls.classify(session.id, { sectors, sdgs }),
    },
    {
      name: 'datasets',
      input: JSON.stringify(datasets),
      run: () => calls.setDatasets(session.id, datasets),
    },
    { name: 'connect', run: () => calls.connect(session.id) },
    { name: 'publish', run: () => calls.publish(session.id) },
  ];
}
