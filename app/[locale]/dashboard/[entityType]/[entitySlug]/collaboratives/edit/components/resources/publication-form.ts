import type { DetailsDraft } from '../../../../publications/model';
import { fileKey, fileProblem } from './file-check.ts';
import type { SaveSession } from './resource-save';
import type { SaveStep } from './save-steps';

export type PublicationErrors = Partial<
  Record<'file' | keyof DetailsDraft, string>
>;

export interface FileLimits {
  extensions: readonly string[];
  maxMegabytes: number;
}

/** `YYYY-MM-DD` in the person's own time zone. */
export function isoDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Everything the backend asks for before it publishes, plus the file. */
export function publicationErrors(
  file: File | null,
  details: DetailsDraft,
  limits: FileLimits,
  today: string
): PublicationErrors {
  const errors: PublicationErrors = {};
  const problem = file
    ? fileProblem(file, limits.extensions, limits.maxMegabytes)
    : 'Upload a file.';
  if (problem) errors.file = problem;
  if (!details.title.trim()) errors.title = 'Enter a publication title.';
  if (!details.description.trim()) errors.description = 'Enter a description.';
  if (!details.resourceTypeId) {
    errors.resourceTypeId = 'Select a publication type.';
  }
  if (details.sectors.length === 0) {
    errors.sectors = 'Select at least one sector.';
  }
  if (details.geographies.length === 0) {
    errors.geographies = 'Select at least one geography.';
  }
  if (details.contributors.length === 0) {
    errors.contributors = 'Add at least one contributor.';
  }
  if (!details.publicationDate) {
    errors.publicationDate = 'Enter the publication date.';
  } else if (details.publicationDate > today) {
    errors.publicationDate = 'The publication date cannot be in the future.';
  }
  if (!details.license) errors.license = 'Select a license.';
  return errors;
}

/** A new file renames the publication only while the title is untouched. */
export function prefillTitle(
  title: string,
  previousPrefill: string,
  nextPrefill: string
): string {
  return !title.trim() || title === previousPrefill ? nextPrefill : title;
}

interface FileCalls {
  list: (publicationId: string) => Promise<string[]>;
  remove: (blockId: string) => Promise<void>;
  upload: (publicationId: string, file: File) => Promise<void>;
}

/** Uploads the file, so that the publication holds this one and no other. */
export function publicationFileStep(
  session: SaveSession,
  file: File,
  calls: FileCalls
): SaveStep {
  return {
    name: 'file',
    input: fileKey(file),
    run: async () => {
      // A file picked before, or an upload whose reply was lost, is still there.
      for (const blockId of await calls.list(session.id)) {
        await calls.remove(blockId);
      }
      await calls.upload(session.id, file);
    },
  };
}
