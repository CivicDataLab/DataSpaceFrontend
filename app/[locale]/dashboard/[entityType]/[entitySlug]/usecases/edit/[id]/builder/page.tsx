'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { graphql } from '@/gql';
import {
  AddUseCaseBuilderDashboardMutation,
  AssetUsage,
  UpdateUseCaseBuilderDashboardMutation,
  UseCaseInputPartial,
} from '@/gql/generated/graphql';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  DropZone,
  SectionCard,
  Spinner,
  Text,
  TextField,
  toast,
} from 'opub-ui';

import { useSettleSaveStatus } from '@/app/[locale]/dashboard/[entityType]/[entitySlug]/provider-flow/edit-status';
import { GraphQL } from '@/lib/api';
import { mediaUrl } from '@/lib/utils';
import MediaImage from '@/components/MediaImage';
import { uploadImage } from '../../../../upload-image';
import { ContentEditor } from '../../components/ContentEditor';
import {
  extractEmbedUrl,
  hasContentBlocks,
  parseUseCaseContent,
  serializeUseCaseContent,
  type UseCaseContentDocument,
} from '../../content-document';
import { useUseCaseEditStatus } from '../../context';
import styles from '../../edit.module.scss';
import { isUseCaseBuilderComplete } from '../../usecase-summary';

interface UploadedImage {
  name?: string | null;
  path?: string | null;
  url?: string | null;
}

const FetchUseCaseBuilder = graphql(`
  query UseCaseBuilderData($filters: UseCaseFilter) {
    useCases(filters: $filters) {
      id
      title
      urlSlug
      summary
      logo {
        name
        url
      }
    }
  }
`);

const UpdateUseCaseBuilder = graphql(`
  mutation updateUseCaseBuilder($data: UseCaseInputPartial!) {
    updateUseCase(data: $data) {
      __typename
      id
      title
      summary
      logo {
        name
        url
      }
    }
  }
`);

const dashboardListQuery = graphql(`
  query useCaseBuilderDashboards($usecaseId: Int!) {
    usecaseDashboards(usecaseId: $usecaseId) {
      id
      name
      link
    }
  }
`);

const addDashboardMutation = graphql(`
  mutation addUseCaseBuilderDashboard(
    $usecaseId: Int!
    $name: String
    $link: String
  ) {
    addUsecaseDashboard(usecaseId: $usecaseId, name: $name, link: $link) {
      success
      errors {
        nonFieldErrors
      }
      data {
        id
        name
        link
      }
    }
  }
`);

const updateDashboardMutation = graphql(`
  mutation updateUseCaseBuilderDashboard(
    $id: String!
    $name: String
    $link: String
  ) {
    updateUsecaseDashboard(id: $id, name: $name, link: $link) {
      success
      errors {
        nonFieldErrors
      }
      data {
        id
        name
        link
      }
    }
  }
`);

const checkDashboardLinkQuery = graphql(`
  query checkUseCaseBuilderDashboardLink($link: String!) {
    checkDashboardLink(link: $link) {
      allowed
      message
    }
  }
`);

const chartListQuery = graphql(`
  query UseCaseWizardCharts {
    getChartData {
      __typename
      ... on TypeResourceChart {
        name
        id
      }
      ... on TypeResourceChartImage {
        name
        id
      }
    }
  }
`);

const MAX_THUMBNAIL_BYTES = 20 * 1024 * 1024;

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  const megabytes = bytes / (1024 * 1024);
  return `${megabytes >= 10 ? Math.round(megabytes) : megabytes.toFixed(1)}MB`;
}

function thumbnailName(file: File | UploadedImage) {
  if (file instanceof File) return file.name;
  const raw = file.name || file.path || 'Thumbnail';
  return raw.split('/').pop() || raw;
}

function dashboardSaveMessage(error: unknown) {
  return typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
    ? error.message
    : 'Unable to save dashboard.';
}

function dashboardRefusal(
  result:
    | {
        success: boolean;
        errors?: { nonFieldErrors?: Array<string | null> | null } | null;
      }
    | null
    | undefined
) {
  if (result?.success) return null;
  return result?.errors?.nonFieldErrors?.[0] || 'Unable to save dashboard.';
}

export default function BuilderPage() {
  const params = useParams<{
    entityType: string;
    entitySlug: string;
    id: string;
  }>();
  const queryClient = useQueryClient();
  const {
    setStatus,
    setBuilderCompleted,
    registerBeforeNavigateHandler,
    stepShowErrors,
  } = useUseCaseEditStatus();

  const usecaseId = Number.parseInt(params.id, 10);
  const ownerArgs = { [params.entityType]: params.entitySlug };

  const builderQuery = useQuery(
    [`fetch_UseCaseBuilder`, params.id, params.entityType, params.entitySlug],
    () =>
      GraphQL(FetchUseCaseBuilder, ownerArgs, {
        filters: { id: params.id },
      }),
    { refetchOnMount: true }
  );

  const dashboardsQuery = useQuery(
    [`fetch_UseCaseBuilderDashboards`, params.id],
    () => GraphQL(dashboardListQuery, ownerArgs, { usecaseId }),
    { enabled: !Number.isNaN(usecaseId) }
  );

  const chartsQuery = useQuery([`use_case_wizard_charts`], () =>
    GraphQL(chartListQuery, ownerArgs)
  );

  const useCase = builderQuery.data?.useCases?.[0];
  const savedDashboard = dashboardsQuery.data?.usecaseDashboards?.[0];

  const [title, setTitle] = useState('');
  const [logo, setLogo] = useState<File | UploadedImage | null>(null);
  const [knownBytes, setKnownBytes] = useState<number | null>(null);
  const [remoteBytes, setRemoteBytes] = useState<number | null>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);
  const [contentDoc, setContentDoc] = useState<UseCaseContentDocument>({
    version: 1,
    subtitle: '',
    blocks: [],
  });
  const savedLink = savedDashboard?.link ?? '';
  const [embedCode, setEmbedCode] = useState(savedLink);
  const [appliedLink, setAppliedLink] = useState(savedLink);
  if (savedLink !== appliedLink) {
    setAppliedLink(savedLink);
    setEmbedCode(savedLink);
  }
  const [linkToCheck, setLinkToCheck] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const link = extractEmbedUrl(embedCode);
      const looksLikeUrl = link.includes('.') || /^https?:\/\//i.test(link);
      setLinkToCheck(looksLikeUrl ? link : '');
    }, 400);
    return () => window.clearTimeout(timer);
  }, [embedCode]);
  // The backend owns the list of allowed dashboard hosts.
  const dashboardLinkCheck = useQuery(
    [`check_UseCaseBuilderDashboardLink`, linkToCheck],
    () => GraphQL(checkDashboardLinkQuery, ownerArgs, { link: linkToCheck }),
    { enabled: Boolean(linkToCheck), staleTime: Infinity }
  );
  const contentDocRef = useRef(contentDoc);
  const titleRef = useRef(title);
  useEffect(() => {
    contentDocRef.current = contentDoc;
    titleRef.current = title;
  });
  const summaryHydratedRef = useRef(false);
  const contentDirtyRef = useRef(false);

  useEffect(() => {
    if (!useCase) return;
    const nextTitle = useCase.title ?? '';
    const nextLogo = useCase.logo ?? null;
    const nextDoc = contentDirtyRef.current
      ? null
      : parseUseCaseContent(useCase.summary);
    summaryHydratedRef.current = true;
    queueMicrotask(() => {
      setTitle(nextTitle);
      setLogo(nextLogo);
      if (nextDoc) setContentDoc(nextDoc);
    });
  }, [useCase]);

  const {
    mutateAsync: updateUseCase,
    isLoading: savingUseCase,
    isError: useCaseFailed,
  } = useMutation(
    (data: { data: UseCaseInputPartial }) =>
      GraphQL(UpdateUseCaseBuilder, ownerArgs, data),
    {
      onSuccess: (res) => {
        const next = res.updateUseCase;
        if (next && 'logo' in next) {
          setLogo(next.logo ?? null);
        }
        void queryClient.invalidateQueries({
          queryKey: [`usecase_wizard_${params.id}`],
        });
        void queryClient.invalidateQueries({
          queryKey: [
            `fetch_UseCaseBuilder`,
            params.id,
            params.entityType,
            params.entitySlug,
          ],
        });
        void queryClient.invalidateQueries({
          queryKey: [`fetch_UsecaseDetails`, params.id],
        });
      },
      onError: (error: unknown) => {
        toast(
          typeof error === 'object' &&
            error !== null &&
            'message' in error &&
            typeof error.message === 'string'
            ? error.message
            : 'Unable to save use case right now.'
        );
      },
    }
  );

  const {
    mutate: addDashboard,
    isLoading: addingDashboard,
    isError: addDashboardFailed,
  } = useMutation(
    (
      input: { usecaseId: number; name: string; link: string }
    ): Promise<AddUseCaseBuilderDashboardMutation> =>
      GraphQL(addDashboardMutation, ownerArgs, input),
    {
      onSuccess: (res) => {
        const refusal = dashboardRefusal(res.addUsecaseDashboard);
        if (refusal) {
          toast(refusal);
          return;
        }
        void dashboardsQuery.refetch();
        toast('Dashboard saved');
      },
      onError: (error: unknown) => {
        toast(dashboardSaveMessage(error));
      },
    }
  );

  const {
    mutate: saveDashboard,
    isLoading: savingDashboard,
    isError: saveDashboardFailed,
  } = useMutation(
    (
      input: { id: string; name: string; link: string }
    ): Promise<UpdateUseCaseBuilderDashboardMutation> =>
      GraphQL(updateDashboardMutation, ownerArgs, input),
    {
      onSuccess: (res) => {
        const refusal = dashboardRefusal(res.updateUsecaseDashboard);
        if (refusal) {
          toast(refusal);
          return;
        }
        void dashboardsQuery.refetch();
        toast('Dashboard saved');
      },
      onError: (error: unknown) => {
        toast(dashboardSaveMessage(error));
      },
    }
  );

  const persistBuilder = useCallback(
    (next?: {
      title?: string;
      document?: UseCaseContentDocument;
      logo?: File | null;
    }) => {
      const includeSummary =
        summaryHydratedRef.current && contentDirtyRef.current;
      const document = next?.document ?? contentDocRef.current;
      const savedSummary = includeSummary
        ? serializeUseCaseContent(document)
        : null;

      return updateUseCase({
        data: {
          id: params.id,
          title: next?.title ?? titleRef.current,
          ...(savedSummary != null ? { summary: savedSummary } : {}),
          ...(next && 'logo' in next ? { logo: next.logo } : {}),
        },
      })
        .then(() => {
          if (
            savedSummary != null &&
            serializeUseCaseContent(contentDocRef.current) === savedSummary
          ) {
            contentDirtyRef.current = false;
          }
        })
        .catch(() => undefined);
    },
    [params.id, updateUseCase]
  );

  const applyThumbnail = (file?: File) => {
    if (!file) return;
    if (file.size > MAX_THUMBNAIL_BYTES) {
      toast('Image must be 20MB or smaller.');
      return;
    }
    setKnownBytes(file.size);
    setLogo(file);
    persistBuilder({ logo: file });
  };

  const removeThumbnail = () => {
    setKnownBytes(null);
    setLogo(null);
    persistBuilder({ logo: null });
  };

  useEffect(() => {
    registerBeforeNavigateHandler(async () => {
      await persistBuilder();
    });
    return () => registerBeforeNavigateHandler(null);
  }, [persistBuilder, registerBeforeNavigateHandler]);

  useSettleSaveStatus(
    savingUseCase || addingDashboard || savingDashboard,
    setStatus,
    useCaseFailed || addDashboardFailed || saveDashboardFailed
  );

  useEffect(() => {
    setBuilderCompleted(
      isUseCaseBuilderComplete({
        title,
        logo,
        summary: serializeUseCaseContent(contentDoc),
      })
    );
  }, [title, logo, contentDoc, setBuilderCompleted]);

  const handleSaveDashboard = () => {
    const link = extractEmbedUrl(embedCode);
    if (!link) {
      toast('Paste a dashboard URL or iframe embed code first.');
      return;
    }
    const name = title.trim() || 'Use Case Dashboard';
    if (savedDashboard?.id) {
      saveDashboard({ id: savedDashboard.id, name, link });
      return;
    }
    addDashboard({ usecaseId, name, link });
  };

  const thumbnailPreview = useMemo(() => {
    if (!logo) return '';
    if (!(logo instanceof File)) return mediaUrl(logo.url);
    return URL.createObjectURL(logo);
  }, [logo]);

  useEffect(() => {
    if (!(logo instanceof File) || !thumbnailPreview) return;
    return () => URL.revokeObjectURL(thumbnailPreview);
  }, [logo, thumbnailPreview]);

  const remoteLogoUrl =
    !logo || logo instanceof File ? null : mediaUrl(logo.url);
  const [syncedRemoteLogoUrl, setSyncedRemoteLogoUrl] = useState(remoteLogoUrl);
  if (remoteLogoUrl !== syncedRemoteLogoUrl) {
    setSyncedRemoteLogoUrl(remoteLogoUrl);
    setRemoteBytes(null);
  }

  useEffect(() => {
    if (!remoteLogoUrl) return;
    const controller = new AbortController();
    fetch(remoteLogoUrl, { method: 'HEAD', signal: controller.signal })
      .then((response) => {
        const length = Number(response.headers.get('content-length'));
        if (Number.isFinite(length) && length > 0) setRemoteBytes(length);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [remoteLogoUrl]);

  const thumbnailBytes =
    logo instanceof File ? logo.size : (knownBytes ?? remoteBytes);

  const chartOptions = (chartsQuery.data?.getChartData ?? [])
    .map((item) => {
      const record = item as {
        id?: string;
        name?: string;
        __typename?: string;
      };
      return {
        id: record.id ?? '',
        name: record.name ?? record.id ?? 'Untitled chart',
        kind: record.__typename,
      };
    })
    .filter((item) => item.id);

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    window.document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  if (builderQuery.isLoading) {
    return (
      <div className="flex h-48 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const titleError =
    stepShowErrors && !title.trim() ? 'Enter a use case title' : undefined;
  const thumbnailError =
    stepShowErrors && !logo ? 'Upload a thumbnail image' : undefined;
  const contentError =
    stepShowErrors && !hasContentBlocks(contentDoc)
      ? 'Add at least one content block'
      : undefined;
  const dashboardUrlError =
    dashboardLinkCheck.data?.checkDashboardLink.allowed === false
      ? dashboardLinkCheck.data.checkDashboardLink.message ||
        'This dashboard link is not allowed.'
      : undefined;

  return (
    <div className="flex flex-col gap-6 px-6">
      <SectionCard
        title="Basic Information"
        description="Introduce your use case with a title, short summary and image."
      >
        <div id="basic-information" className="flex flex-col gap-5">
          <div>
            <div className="flex flex-col gap-1">
              <Text variant="bodyMd" fontWeight="medium">
                Thumbnail
                <span className="ml-2 text-[#D43131]">*</span>
              </Text>
              <Text variant="bodySm" color="subdued">
                Upload an image that represents this Use Case.
              </Text>
            </div>
            <div className="mt-3">
              <input
                ref={thumbnailInputRef}
                className={styles.thumbnailInput}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  applyThumbnail(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              {thumbnailPreview ? (
                <div className="flex flex-col gap-2">
                  <div className={styles.thumbnailRow}>
                    <MediaImage
                      src={thumbnailPreview}
                      alt="Thumbnail"
                      width={200}
                      height={200}
                      loading="lazy"
                      className={styles.thumbnailPreview}
                    />
                    <div className={styles.thumbnailMeta}>
                      <Text variant="bodyMd" fontWeight="semibold" truncate>
                        {logo ? thumbnailName(logo) : 'Thumbnail'}
                      </Text>
                      {thumbnailBytes ? (
                        <Text variant="bodySm" color="subdued">
                          {formatFileSize(thumbnailBytes)}
                        </Text>
                      ) : null}
                    </div>
                    <div className={styles.thumbnailActions}>
                      <Button
                        kind="neutral"
                        size="medium"
                        onClick={() => thumbnailInputRef.current?.click()}
                      >
                        Replace
                      </Button>
                      <Button
                        kind="tertiary"
                        size="slim"
                        onClick={removeThumbnail}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                  <Text variant="bodySm" color="disabled">
                    JPG, PNG or WEBP. Max 20MB.
                  </Text>
                </div>
              ) : (
                <DropZone
                  name="thumbnail"
                  type="image"
                  accept=".jpg,.jpeg,.png,.webp"
                  allowMultiple={false}
                  error={thumbnailError}
                  onDrop={(_files, accepted) => applyThumbnail(accepted[0])}
                >
                  <DropZone.FileUpload
                    actionTitle="Browse File"
                    actionHint="Drag and drop an image here, or click to browse. JPG, PNG or WEBP. Max 20MB."
                  />
                </DropZone>
              )}
            </div>
          </div>
          <TextField
            label="Use Case Title"
            name="useCaseTitle"
            required
            requiredIndicator
            error={titleError}
            placeholder="e.g. Maternal Health Monitoring in Rural Districts"
            value={title}
            onChange={(value) => {
              setStatus('unsaved');
              setTitle(value);
            }}
            onBlur={() => persistBuilder({ title })}
          />
          <TextField
            label="Subtitle"
            name="useCaseSubtitle"
            helpText="Add a short, one-line summary."
            placeholder="Keep it concise..."
            value={contentDoc.subtitle}
            onChange={(value) => {
              setStatus('unsaved');
              if (value !== contentDocRef.current.subtitle) {
                contentDirtyRef.current = true;
              }
              const next = { ...contentDocRef.current, subtitle: value };
              contentDocRef.current = next;
              setContentDoc(next);
            }}
            onBlur={() => persistBuilder({ document: contentDocRef.current })}
          />
        </div>
      </SectionCard>

      <SectionCard
        title={
          <>
            Content{' '}
            <Text as="span" color="critical">
              *
            </Text>
          </>
        }
        description="Add the main information that explains this content."
        className={styles.overflowVisible}
      >
        <div id="content">
          <ContentEditor
            blocks={contentDoc.blocks}
            chartOptions={chartOptions}
            onUploadImage={(file) =>
              uploadImage(file, {
                usedIn: AssetUsage.UseCases,
                urlSlug: useCase?.urlSlug,
                ownerArgs,
              })
            }
            onChange={(blocks) => {
              setStatus('unsaved');
              if (
                JSON.stringify(blocks) !==
                JSON.stringify(contentDocRef.current.blocks)
              ) {
                contentDirtyRef.current = true;
              }
              const next = { ...contentDocRef.current, blocks };
              contentDocRef.current = next;
              setContentDoc(next);
            }}
            onSave={(blocks) => {
              contentDirtyRef.current = true;
              const document = { ...contentDocRef.current, blocks };
              contentDocRef.current = document;
              persistBuilder({ document });
            }}
          />
          {contentError ? (
            <div id="use-case-content-error" className="mt-2">
              <Text variant="bodySm" color="critical">
                {contentError}
              </Text>
            </div>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title="Embedded Dashboard"
        description="Link an external dashboard to this Use Case by pasting its URL from your provider, such as Superset. Only one dashboard is allowed."
      >
        <div id="embedded-dashboard" className="flex flex-col gap-3">
          <TextField
            label="Dashboard URL"
            name="dashboardEmbed"
            multiline
            placeholder="Paste your dashboard iframe embed code here..."
            value={embedCode}
            error={dashboardUrlError}
            onChange={setEmbedCode}
          />
          <div>
            <Button
              onClick={handleSaveDashboard}
              className="hover:bg-[var(--blue-primary-text)]"
            >
              Save Dashboard
            </Button>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
