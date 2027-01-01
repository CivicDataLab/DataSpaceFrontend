'use client';

import { useState } from 'react';
import { DatasetLicense } from '@/gql/generated/graphql';
import { useDatasetLicenses } from '@/hooks/useDatasetLicenses';
import { useQuery } from '@tanstack/react-query';
import { Combobox, SectionCard, Select, TextField } from 'opub-ui';

import { useDashboardStore } from '@/config/store';
import { GraphQL } from '@/lib/api';
import { submitForReview } from '../../../../provider-flow/review/use-review';
import {
  emptyDetails,
  fileDisplayTitle,
  MAX_PUBLICATION_FILE_BYTES,
  PUBLICATION_FILE_EXTENSIONS,
  publicationWriteInput,
  type DetailsDraft,
  type TagOption,
} from '../../../../publications/model';
import {
  addPublicationFileMutation,
  createPublicationMutation,
  deletePublicationMutation,
  publicationEditorQuery,
  publicationReferenceQuery,
  publishPublicationMutation,
  removePublicationBlockMutation,
  updatePublicationMutation,
} from '../../../../publications/queries';
import { FetchUsers } from '../../../../usecases/edit/[id]/contributors/query';
import { fileProblem } from './file-check';
import { FileField } from './FileField';
import {
  isoDate,
  prefillTitle,
  publicationErrors,
  publicationFileStep,
} from './publication-form';
import {
  publishFirstSteps,
  requireItemId,
  requireSuccess,
} from './resource-save';
import { requiredTitle, ResourceForm } from './ResourceForm';
import { SearchPicker } from './SearchPicker';
import type { AddResourceSheetProps } from './types';
import { useOpenCount, useResourceSave } from './use-resource-save';

const FILE_LIMITS = {
  extensions: PUBLICATION_FILE_EXTENSIONS,
  maxMegabytes: MAX_PUBLICATION_FILE_BYTES / (1024 * 1024),
};
// The backend's limits.
const MAX_TITLE = 300;
const MAX_DESCRIPTION = 1000;

type PublicationForm = Omit<DetailsDraft, 'contributors'> & {
  /** Null until someone edits it: the signed-in user may load late. */
  contributors: DetailsDraft['contributors'] | null;
};

const tagOptions = (value: string | TagOption[]): TagOption[] =>
  Array.isArray(value) ? value : [];

export function AddPublicationSheet(
  props: AddResourceSheetProps
): React.ReactElement {
  return <PublicationForm key={useOpenCount(props.open)} {...props} />;
}

function PublicationForm({
  open,
  ownerArgs,
  onConnect,
  ...rest
}: AddResourceSheetProps): React.ReactElement {
  const me = useDashboardStore((state) => state.userDetails?.me);
  const { licenses } = useDatasetLicenses();
  const [today] = useState(() => isoDate(new Date()));
  const [file, setFile] = useState<File | null>(null);
  /** The title taken from the last file, to tell it from a typed one. */
  const [prefill, setPrefill] = useState('');
  const [form, setForm] = useState<PublicationForm>(() => ({
    ...emptyDetails(),
    publicationDate: today,
    license: DatasetLicense.CcBy_4_0Attribution,
    contributors: null,
  }));

  const lists = useQuery(
    ['publication_form_reference'],
    () => GraphQL(publicationReferenceQuery, ownerArgs),
    { enabled: open }
  );
  const options = (items?: Array<{ id: string | number; name: string }>) =>
    items?.map((item) => ({ label: item.name, value: String(item.id) })) ?? [];
  const types = options(lists.data?.resourceTypes);
  const sectors = options(lists.data?.sectors);
  const geographies = options(lists.data?.geographies);

  const save = useResourceSave({
    ...rest,
    noun: 'publication',
    deleteDraft: async (publicationId) => {
      const result = await GraphQL(deletePublicationMutation, ownerArgs, {
        publicationId,
      });
      requireSuccess(
        result.deletePublication,
        'The publication was created but could not be removed.'
      );
    },
  });

  const signedInUser = me?.id
    ? [
        {
          id: me.id,
          name:
            [me.firstName, me.lastName].filter(Boolean).join(' ') ||
            me.username ||
            'You',
        },
      ]
    : [];
  const details: DetailsDraft = {
    ...form,
    contributors: form.contributors ?? signedInUser,
  };
  const problems = publicationErrors(file, details, FILE_LIMITS, today);
  const errors = save.attempts > 0 ? problems : {};
  const update = (patch: Partial<PublicationForm>): void =>
    setForm((current) => ({ ...current, ...patch }));

  const pickFile = (next: File | null): void => {
    setFile(next);
    if (
      !next ||
      fileProblem(next, FILE_LIMITS.extensions, FILE_LIMITS.maxMegabytes)
    ) {
      return;
    }
    const title = fileDisplayTitle(next.name).slice(0, MAX_TITLE);
    update({ title: prefillTitle(form.title, prefill, title) });
    setPrefill(title);
  };

  const submit = (): void =>
    save.submit(problems, (session) => {
      if (!file) return [];
      const written = publicationWriteInput(details);
      const input = { ...written, license: written.license as DatasetLicense };
      return publishFirstSteps(
        session,
        input,
        {
          create: async (values) => {
            const result = await GraphQL(createPublicationMutation, ownerArgs, {
              input: values,
            });
            const failed = 'Could not create the publication.';
            return requireItemId(
              requireSuccess(result.createPublication, failed),
              failed
            );
          },
          update: async (id, values) => {
            const result = await GraphQL(updatePublicationMutation, ownerArgs, {
              input: { id, ...values },
            });
            requireSuccess(
              result.updatePublication,
              'Could not save the publication.'
            );
          },
          publish: async (publicationId) => {
            const result = await GraphQL(
              publishPublicationMutation,
              ownerArgs,
              {
                publicationId,
              }
            );
            requireSuccess(
              result.publishPublication,
              'Could not publish the publication.'
            );
          },
          connect: onConnect,
          submit: rest.canPublish
            ? undefined
            : (id) => submitForReview(ownerArgs, 'PUBLICATION', id),
        },
        [
          publicationFileStep(session, file, {
            list: async (publicationId) => {
              const result = await GraphQL(publicationEditorQuery, ownerArgs, {
                publicationId,
              });
              return (
                result.getPublication?.blocks?.map((block) => block.id) ?? []
              );
            },
            remove: async (blockId) => {
              const result = await GraphQL(
                removePublicationBlockMutation,
                ownerArgs,
                { blockId }
              );
              requireSuccess(
                result.removePublicationBlock,
                'Could not replace the file.'
              );
            },
            upload: async (publicationId, picked) => {
              const result = await GraphQL(
                addPublicationFileMutation,
                ownerArgs,
                {
                  publicationId,
                  file: picked,
                  title: fileDisplayTitle(picked.name),
                }
              );
              requireSuccess(
                result.addPublicationFileBlock,
                `${picked.name} could not be uploaded.`
              );
            },
          }),
        ]
      );
    });

  const searchPeople = async (searchTerm: string) => {
    const result = await GraphQL(FetchUsers, ownerArgs, {
      limit: 8,
      searchTerm,
    });
    return result.searchUsers.map((user) => ({
      value: user.id,
      label: user.fullName,
      hint: user.username,
    }));
  };

  return (
    <ResourceForm
      open={open}
      title="Add Publication"
      intro="Add supporting content such as reports, presentations, or reading material."
      noun="publication"
      submitLabel="Add Publication"
      save={save}
      onSubmit={submit}
      onReload={lists.isError ? () => void lists.refetch() : undefined}
    >
      <SectionCard
        title={requiredTitle('File Upload')}
        description="Upload the file first — the title below is prefilled from it."
      >
        <FileField
          name="publicationFile"
          label="Upload the publication file"
          {...FILE_LIMITS}
          file={file}
          error={file ? problems.file : errors.file}
          disabled={save.saving || save.locked}
          onPick={pickFile}
        />
      </SectionCard>

      <SectionCard title="Publication Details">
        <div className="flex flex-col gap-4">
          <TextField
            name="publicationTitle"
            label="Publication Title"
            requiredIndicator
            maxLength={MAX_TITLE}
            value={form.title}
            error={errors.title}
            onChange={(title) => update({ title })}
          />
          <TextField
            name="publicationDescription"
            label="Description"
            requiredIndicator
            multiline={4}
            maxLength={MAX_DESCRIPTION}
            showCharacterCount
            value={form.description}
            error={errors.description}
            onChange={(description) => update({ description })}
          />
          <Select
            name="publicationType"
            label="Publication Type"
            requiredIndicator
            placeholder="Select"
            options={types}
            value={form.resourceTypeId}
            error={errors.resourceTypeId}
            onChange={(resourceTypeId) => update({ resourceTypeId })}
          />
          {/* The Combobox keeps its first list, so it starts again once loaded. */}
          <Combobox
            key={`sectors-${sectors.length}`}
            displaySelected
            variant="bright"
            name="publicationSectors"
            label="Sector"
            requiredIndicator
            placeholder="Select sectors..."
            list={sectors}
            selectedValue={form.sectors}
            error={errors.sectors}
            onChange={(value) => update({ sectors: tagOptions(value) })}
          />
          <Combobox
            key={`geographies-${geographies.length}`}
            displaySelected
            variant="bright"
            name="publicationGeographies"
            label="Geography"
            requiredIndicator
            placeholder="Select geographies..."
            list={geographies}
            selectedValue={form.geographies}
            error={errors.geographies}
            onChange={(value) => update({ geographies: tagOptions(value) })}
          />
          <SearchPicker
            name="contributors"
            label="Contributors"
            placeholder="Search people by name..."
            error={errors.contributors}
            selected={details.contributors.map((person) => ({
              value: person.id,
              label: person.name,
            }))}
            onChange={(people) =>
              update({
                contributors: people.map((person) => ({
                  id: person.value,
                  name: person.label,
                })),
              })
            }
            search={searchPeople}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              name="publicationDate"
              label="Publication Date"
              type="date"
              requiredIndicator
              max={today}
              value={form.publicationDate}
              error={errors.publicationDate}
              onChange={(publicationDate) => update({ publicationDate })}
            />
            <Select
              name="publicationLicense"
              label="License"
              requiredIndicator
              placeholder="Select"
              options={licenses}
              value={form.license}
              error={errors.license}
              onChange={(license) => update({ license })}
            />
          </div>
        </div>
      </SectionCard>
    </ResourceForm>
  );
}
