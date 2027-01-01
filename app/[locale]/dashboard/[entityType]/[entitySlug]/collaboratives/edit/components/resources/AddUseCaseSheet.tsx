'use client';

import { useState } from 'react';
import { fetchDatasets } from '@/fetch';
import { useQuery } from '@tanstack/react-query';
import { Combobox, SectionCard, TextField } from 'opub-ui';

import { GraphQL } from '@/lib/api';
import RichTextEditor from '@/components/RichTextEditor/RichTextEditor';
import { submitForReview } from '../../../../provider-flow/review/use-review';
import {
  isRichTextEmpty,
  serializeUseCaseContent,
} from '../../../../usecases/edit/content-document';
import { FileField } from './FileField';
import { requireItemId } from './resource-save';
import { requiredTitle, ResourceForm } from './ResourceForm';
import { SearchPicker } from './SearchPicker';
import type { AddResourceSheetProps } from './types';
import { useOpenCount, useResourceSave } from './use-resource-save';
import {
  getUseCaseContent,
  getUseCaseErrors,
  getUseCaseSteps,
  THUMBNAIL_EXTENSIONS,
  THUMBNAIL_MAX_MEGABYTES,
  type Option,
  type UseCaseForm,
} from './usecase-form';
import {
  classifyUseCaseMutation,
  createUseCaseMutation,
  deleteUseCaseDraftMutation,
  publishUseCaseMutation,
  saveUseCaseDetailsMutation,
  setUseCaseDatasetsMutation,
  useCaseFormOptionsQuery,
} from './usecase-queries';

// The backend's column size.
const MAX_TITLE = 200;

export interface AddUseCaseSheetProps extends AddResourceSheetProps {
  /** Datasets already connected to the Collaborative, chosen from the start. */
  datasets: Option[];
}

const asOptions = (value: string | Option[]): Option[] =>
  Array.isArray(value) ? value : [];
const values = (options: Option[]): string[] =>
  options.map((option) => option.value);

async function searchDatasets(query: string) {
  const search = new URLSearchParams({ query, size: '10', page: '1' });
  const response = (await fetchDatasets(`?${search.toString()}`)) as {
    results?: Array<{ id: string; title: string; sectors?: string[] }>;
  };
  return (response.results ?? []).map((dataset) => ({
    value: String(dataset.id),
    label: dataset.title,
    hint: dataset.sectors?.join(', '),
  }));
}

export function AddUseCaseSheet(
  props: AddUseCaseSheetProps
): React.ReactElement {
  return <UseCaseSheetForm key={useOpenCount(props.open)} {...props} />;
}

function UseCaseSheetForm({
  open,
  ownerArgs,
  onConnect,
  datasets,
  ...rest
}: AddUseCaseSheetProps): React.ReactElement {
  const [form, setForm] = useState<UseCaseForm>(() => ({
    thumbnail: null,
    title: '',
    content: '',
    sectors: [],
    sdgs: [],
    datasets,
  }));

  const lists = useQuery(
    ['resource_usecase_options'],
    () => GraphQL(useCaseFormOptionsQuery, ownerArgs),
    { enabled: open }
  );
  const sectors =
    lists.data?.sectors.map((item) => ({ label: item.name, value: item.id })) ??
    [];
  const sdgs =
    lists.data?.sdgs.map((item) => ({
      label: `${String(item.number ?? item.code.replace('SDG', '')).padStart(2, '0')}. ${item.name}`,
      value: item.id,
    })) ?? [];

  const save = useResourceSave({
    ...rest,
    noun: 'use case',
    deleteDraft: async (useCaseId) => {
      const result = await GraphQL(deleteUseCaseDraftMutation, ownerArgs, {
        useCaseId,
      });
      if (!result.deleteUseCase) {
        throw new Error('The use case was created but could not be removed.');
      }
    },
  });

  const problems = getUseCaseErrors(form);
  const errors = save.attempts > 0 ? problems : {};
  const update = (patch: Partial<UseCaseForm>): void =>
    setForm((current) => ({ ...current, ...patch }));

  const submit = (): void =>
    save.submit(problems, (session) => {
      if (!form.thumbnail) return [];
      return getUseCaseSteps(
        session,
        {
          title: form.title.trim(),
          summary: serializeUseCaseContent(getUseCaseContent(form.content)),
          thumbnail: form.thumbnail,
          sectors: values(form.sectors),
          sdgs: values(form.sdgs),
          datasets: values(form.datasets),
        },
        {
          create: async () => {
            const result = await GraphQL(createUseCaseMutation, ownerArgs);
            return requireItemId(
              result.addUseCase,
              'Could not create the use case.'
            );
          },
          saveDetails: async (id, { title, summary, thumbnail }) => {
            const result = await GraphQL(
              saveUseCaseDetailsMutation,
              ownerArgs,
              { data: { id, title, summary, logo: thumbnail } }
            );
            requireItemId(result.updateUseCase, 'Could not save the use case.');
          },
          classify: async (id, groups) => {
            const result = await GraphQL(classifyUseCaseMutation, ownerArgs, {
              input: { id, metadata: [], tags: [], ...groups },
            });
            requireItemId(
              result.addUpdateUsecaseMetadata,
              'Could not save the sectors and SDG goals.'
            );
          },
          setDatasets: async (useCaseId, datasetIds) => {
            const result = await GraphQL(
              setUseCaseDatasetsMutation,
              ownerArgs,
              { useCaseId, datasetIds }
            );
            requireItemId(
              result.updateUsecaseDatasets,
              'Could not connect the datasets to the use case.'
            );
          },
          connect: onConnect,
          publish: async (useCaseId) => {
            if (!rest.canPublish) {
              await submitForReview(ownerArgs, 'USE_CASE', useCaseId);
              return;
            }
            const result = await GraphQL(publishUseCaseMutation, ownerArgs, {
              useCaseId,
            });
            requireItemId(
              result.publishUseCase,
              'Could not publish the use case.'
            );
          },
        }
      );
    });

  return (
    <ResourceForm
      open={open}
      title="Create Use Case"
      intro="Create the essential use case information and connect it to this Collaborative."
      noun="use case"
      submitLabel="Create & Add Use Case"
      save={save}
      onSubmit={submit}
      onReload={lists.isError ? () => void lists.refetch() : undefined}
    >
      <SectionCard
        title={requiredTitle('Thumbnail')}
        description="Upload an image that represents this Use Case."
      >
        <FileField
          name="useCaseThumbnail"
          label="Upload a thumbnail image"
          extensions={THUMBNAIL_EXTENSIONS}
          maxMegabytes={THUMBNAIL_MAX_MEGABYTES}
          file={form.thumbnail}
          error={form.thumbnail ? problems.thumbnail : errors.thumbnail}
          disabled={save.saving}
          onPick={(thumbnail) => update({ thumbnail })}
        />
      </SectionCard>

      <SectionCard title="Use Case Details">
        <TextField
          name="useCaseTitle"
          label="Use Case Title"
          requiredIndicator
          maxLength={MAX_TITLE}
          placeholder="e.g. Maternal Health Monitoring in Rural Districts"
          value={form.title}
          error={errors.title}
          onChange={(title) => update({ title })}
        />
      </SectionCard>

      <SectionCard
        title={requiredTitle('Content')}
        description="Add the main information that explains this content."
      >
        <RichTextEditor
          value={form.content}
          placeholder="Write some text..."
          error={errors.content}
          onChange={(html) =>
            update({ content: isRichTextEmpty(html) ? '' : html })
          }
        />
      </SectionCard>

      <SectionCard title="Classification">
        <div className="flex flex-col gap-4">
          {/* The Combobox keeps its first list, so it starts again once loaded. */}
          <Combobox
            key={`sectors-${sectors.length}`}
            displaySelected
            variant="bright"
            name="useCaseSectors"
            label="Sectors"
            requiredIndicator
            placeholder="Select sectors..."
            list={sectors}
            selectedValue={form.sectors}
            error={errors.sectors}
            onChange={(value) => update({ sectors: asOptions(value) })}
          />
          <Combobox
            key={`sdgs-${sdgs.length}`}
            displaySelected
            variant="bright"
            name="useCaseSdgs"
            label="SDG Goals"
            requiredIndicator
            placeholder="Select SDG goals..."
            list={sdgs}
            selectedValue={form.sdgs}
            error={errors.sdgs}
            onChange={(value) => update({ sdgs: asOptions(value) })}
          />
        </div>
      </SectionCard>

      <SectionCard
        title="Datasets"
        description="Connect published datasets related to this Use Case."
      >
        <SearchPicker
          name="useCaseDatasets"
          label="Datasets"
          placeholder="Search published datasets..."
          error={errors.datasets}
          selected={form.datasets}
          onChange={(picked) => update({ datasets: picked })}
          search={searchDatasets}
        />
      </SectionCard>
    </ResourceForm>
  );
}
