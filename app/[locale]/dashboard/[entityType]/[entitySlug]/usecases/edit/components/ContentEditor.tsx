'use client';

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
} from 'react';
import dynamic from 'next/dynamic';
import {
  IconChartBar,
  IconCheck,
  IconChevronDown,
  IconChevronUp,
  IconCopy,
  IconExternalLink,
  IconLink,
  IconPencil,
  IconPhoto,
  IconPlus,
  IconQuote,
  IconTextCaption,
  IconTrash,
} from '@tabler/icons-react';
import {
  Button,
  Combobox,
  DropZone,
  Icon,
  Popover,
  Spinner,
  Text,
  TextField,
  toast,
} from 'opub-ui';

import {
  IMAGE_UPLOAD_ACCEPT,
  IMAGE_UPLOAD_HINT,
  type UploadImage,
} from '@/lib/image-upload';
import {
  ChartBlock,
  ContentBlock,
  ContentBlockType,
  createBlockId,
  HIGHLIGHT_TONES,
  HighlightBlock,
  ImageBlock,
  isBlockEmpty,
  isHostedImageUrl,
  LinkBlock,
  TextBlock,
} from '../content-document';

const ReactQuill = dynamic(() => import('react-quill-new'), {
  ssr: false,
  loading: () => (
    <div className="h-32 animate-pulse rounded-2 bg-baseGraySlateSolid3" />
  ),
});
import styles from '../edit.module.scss';
import {
  ContentBlockView,
  SelectedChartPreview,
} from './ContentBlocksRenderer';

import 'react-quill-new/dist/quill.snow.css';

interface ChartOption {
  id: string;
  name: string;
  kind?: string;
}

interface ContentEditorProps {
  blocks: ContentBlock[];
  onChange: (blocks: ContentBlock[]) => void;
  onSave: (blocks: ContentBlock[]) => void;
  onUploadImage: UploadImage;
  chartOptions?: ChartOption[];
  showErrors?: boolean;
}

const BLOCK_TYPES: Array<{
  type: ContentBlockType;
  label: string;
  icon: typeof IconTextCaption;
}> = [
  { type: 'text', label: 'Text', icon: IconTextCaption },
  { type: 'image', label: 'Image', icon: IconPhoto },
  { type: 'chart', label: 'Chart', icon: IconChartBar },
  { type: 'highlight', label: 'Highlight', icon: IconQuote },
  { type: 'link', label: 'Link / Embed', icon: IconLink },
];

function createBlock(type: ContentBlockType): ContentBlock {
  const id = createBlockId();
  switch (type) {
    case 'image':
      return { id, type, src: '', caption: '' };
    case 'chart':
      return { id, type, chartId: '', chartName: '', caption: '' };
    case 'highlight':
      return { id, type, title: '', body: '', tone: 'blue' };
    case 'link':
      return { id, type, label: '', url: '', description: '' };
    default:
      return { id, type: 'text', html: '' };
  }
}

export function ContentEditor({
  blocks,
  onChange,
  onSave,
  onUploadImage,
  chartOptions = [],
  showErrors,
}: ContentEditorProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const blocksRef = useRef(blocks);
  useEffect(() => {
    blocksRef.current = blocks;
  });

  const updateBlock = (id: string, next: ContentBlock, persist = false) => {
    const nextBlocks = blocksRef.current.map((block) =>
      block.id === id ? next : block
    );
    blocksRef.current = nextBlocks;
    onChange(nextBlocks);
    if (persist) onSave(nextBlocks);
  };

  // The block may have changed, moved or gone while its image was uploading.
  const setBlockImage = (id: string, src: string) => {
    const block = blocksRef.current.find((item) => item.id === id);
    if (block?.type === 'image') updateBlock(id, { ...block, src }, true);
  };

  const toggleBlock = (id: string) => {
    if (activeId === id) {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement) focused.blur();
      onSave(blocksRef.current);
      setActiveId(null);
      return;
    }
    setActiveId(id);
  };

  const addBlock = (type: ContentBlockType) => {
    const next = createBlock(type);
    if (next.type === 'highlight') {
      const used = blocks.filter((item) => item.type === 'highlight').length;
      next.tone = HIGHLIGHT_TONES[used % HIGHLIGHT_TONES.length];
    }
    const nextBlocks = [...blocks, next];
    onChange(nextBlocks);
    onSave(nextBlocks);
    setActiveId(next.id);
    setMenuOpen(false);
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= blocks.length) return;
    const nextBlocks = [...blocks];
    const [item] = nextBlocks.splice(index, 1);
    nextBlocks.splice(target, 0, item);
    onChange(nextBlocks);
    onSave(nextBlocks);
  };

  const duplicateBlock = (index: number) => {
    const copy = { ...blocks[index], id: createBlockId() };
    const nextBlocks = [
      ...blocks.slice(0, index + 1),
      copy,
      ...blocks.slice(index + 1),
    ];
    onChange(nextBlocks);
    onSave(nextBlocks);
    setActiveId(copy.id);
  };

  const deleteBlock = (id: string) => {
    const nextBlocks = blocks.filter((block) => block.id !== id);
    onChange(nextBlocks);
    onSave(nextBlocks);
    if (activeId === id) setActiveId(null);
  };

  return (
    <div className={styles.canvas}>
      {blocks.length === 0 ? (
        <div className={styles.canvasEmpty}>
          <Text color="subdued">Your Use Case is ready to be built.</Text>
          <AddContentMenu
            open={menuOpen}
            onOpenChange={setMenuOpen}
            onSelect={addBlock}
          />
        </div>
      ) : (
        <>
          <div className={styles.canvasBody}>
            {blocks.map((block, index) => {
              const active = activeId === block.id;

              return (
                <BlockFrame
                  key={block.id}
                  active={active}
                  isFirst={index === 0}
                  isLast={index === blocks.length - 1}
                  onActivate={() => setActiveId(block.id)}
                  onToggle={() => toggleBlock(block.id)}
                  onMoveUp={() => moveBlock(index, -1)}
                  onMoveDown={() => moveBlock(index, 1)}
                  onDuplicate={() => duplicateBlock(index)}
                  onDelete={() => deleteBlock(block.id)}
                >
                  {!active ? (
                    isBlockEmpty(block) ? (
                      <Text color="subdued">Empty {block.type} block</Text>
                    ) : (
                      <ContentBlockView block={block} />
                    )
                  ) : null}
                  {active && block.type === 'text' ? (
                    <TextBlockEditor
                      block={block}
                      onChange={(next) => updateBlock(block.id, next)}
                      onBlur={(next) => updateBlock(block.id, next, true)}
                    />
                  ) : null}
                  {active && block.type === 'image' ? (
                    <ImageBlockEditor
                      block={block}
                      showErrors={showErrors}
                      onUploadImage={onUploadImage}
                      onUploaded={(src) => setBlockImage(block.id, src)}
                      onChange={(next, persist) =>
                        updateBlock(block.id, next, persist)
                      }
                    />
                  ) : null}
                  {active && block.type === 'chart' ? (
                    <ChartBlockEditor
                      block={block}
                      options={chartOptions}
                      onChange={(next) => updateBlock(block.id, next)}
                      onBlur={(next) => updateBlock(block.id, next, true)}
                    />
                  ) : null}
                  {active && block.type === 'highlight' ? (
                    <HighlightBlockEditor
                      block={block}
                      onChange={(next) => updateBlock(block.id, next)}
                      onBlur={(next) => updateBlock(block.id, next, true)}
                    />
                  ) : null}
                  {active && block.type === 'link' ? (
                    <LinkBlockEditor
                      block={block}
                      onChange={(next) => updateBlock(block.id, next)}
                      onBlur={(next) => updateBlock(block.id, next, true)}
                    />
                  ) : null}
                </BlockFrame>
              );
            })}
          </div>
          <div className={styles.addContentFooter}>
            <AddContentMenu
              open={menuOpen}
              onOpenChange={setMenuOpen}
              onSelect={addBlock}
            />
          </div>
        </>
      )}
    </div>
  );
}

function AddContentMenu({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (type: ContentBlockType) => void;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger>
        <Button kind="neutral" icon={<Icon source={IconPlus} size={16} />}>
          Add Content
        </Button>
      </Popover.Trigger>
      <Popover.Content align="start" side="top" sideOffset={8}>
        <div className={styles.menu}>
          {BLOCK_TYPES.map((item) => (
            <button
              key={item.type}
              type="button"
              className={styles.menuItem}
              onClick={() => onSelect(item.type)}
            >
              <item.icon size={16} stroke={1.75} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </Popover.Content>
    </Popover>
  );
}

function BlockFrame({
  children,
  active,
  isFirst,
  isLast,
  onActivate,
  onToggle,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onDelete,
}: {
  children: React.ReactNode;
  active: boolean;
  isFirst: boolean;
  isLast: boolean;
  onActivate: () => void;
  onToggle: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={`${styles.block} ${active ? styles.blockActive : ''}`}
      onClick={active ? undefined : onActivate}
    >
      <div
        className={`${styles.toolbar} ${active ? styles.toolbarVisible : ''}`}
        onClick={(event) => event.stopPropagation()}
      >
        <Button
          kind="tertiary"
          onClick={onToggle}
          aria-label={active ? 'Done editing' : 'Edit block'}
        >
          {active ? (
            <IconCheck size={14} className="text-primaryBlue" />
          ) : (
            <IconPencil size={14} />
          )}
        </Button>
        <Button
          kind="tertiary"
          onClick={onMoveUp}
          disabled={isFirst}
          aria-label="Move up"
        >
          <IconChevronUp size={14} />
        </Button>
        <Button
          kind="tertiary"
          onClick={onMoveDown}
          disabled={isLast}
          aria-label="Move down"
        >
          <IconChevronDown size={14} />
        </Button>
        <Button
          kind="tertiary"
          onClick={onDuplicate}
          aria-label="Duplicate block"
        >
          <IconCopy size={14} />
        </Button>
        <Button kind="tertiary" onClick={onDelete} aria-label="Delete block">
          <IconTrash size={14} className="text-baseRedSolid9" />
        </Button>
      </div>
      {children}
    </div>
  );
}

function TextBlockEditor({
  block,
  onChange,
  onBlur,
}: {
  block: TextBlock;
  onChange: (block: TextBlock) => void;
  onBlur: (block: TextBlock) => void;
}) {
  const modules = useMemo(
    () => ({
      toolbar: [
        [{ header: [2, 3, false] }],
        ['blockquote'],
        ['bold', 'italic', 'underline'],
        [{ list: 'bullet' }, { list: 'ordered' }],
        ['link'],
      ],
    }),
    []
  );

  return (
    <div className="content-text-editor">
      <ReactQuill
        theme="snow"
        value={block.html}
        placeholder="Write some text..."
        modules={modules}
        onChange={(value) => onChange({ ...block, html: value })}
        onBlur={(_range, _source, editor) =>
          onBlur({ ...block, html: editor.getHTML() })
        }
      />
    </div>
  );
}

function ImageBlockEditor({
  block,
  onChange,
  onUploadImage,
  onUploaded,
  showErrors,
}: {
  block: ImageBlock;
  onChange: (block: ImageBlock, persist: boolean) => void;
  onUploadImage: UploadImage;
  onUploaded: (src: string) => void;
  showErrors?: boolean;
}) {
  const imageUrl =
    block.src.startsWith('data:') || block.src.startsWith('blob:')
      ? ''
      : block.src;
  const previewUrl = isHostedImageUrl(imageUrl) ? imageUrl : '';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);

  const upload = async (file?: File) => {
    if (!file || isUploading) return;
    setIsUploading(true);
    try {
      onUploaded(await onUploadImage(file));
    } catch (error) {
      toast(
        error instanceof Error ? error.message : 'Could not upload the image.'
      );
    }
    setIsUploading(false);
  };

  return (
    <figure>
      {previewUrl ? (
        // A pasted URL can be any host. next/image only allows configured hosts.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={previewUrl}
          alt={block.caption || 'Use case image'}
          className="h-auto w-full rounded-2 border-1 border-solid border-baseGraySlateSolid6 object-cover"
        />
      ) : null}
      <div role="status">
        {isUploading ? (
          <div className="flex items-center gap-2 py-2">
            <Spinner size={16} />
            <Text variant="bodySm" color="subdued">
              Uploading image…
            </Text>
          </div>
        ) : null}
      </div>
      {!isUploading && previewUrl ? (
        <div className="mt-2">
          <input
            ref={fileInputRef}
            type="file"
            accept={IMAGE_UPLOAD_ACCEPT}
            aria-label="Replace image"
            className="hidden"
            onChange={(event) => {
              void upload(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <Button
            kind="neutral"
            size="slim"
            onClick={() => fileInputRef.current?.click()}
          >
            Replace
          </Button>
        </div>
      ) : null}
      {!isUploading && !previewUrl ? (
        <DropZone
          name={`content-image-${block.id}`}
          label="Upload an image"
          labelHidden
          type="image"
          accept={IMAGE_UPLOAD_ACCEPT}
          allowMultiple={false}
          onDrop={(files) => void upload(files[0])}
        >
          <DropZone.FileUpload
            actionTitle="Browse File"
            actionHint={`Drag and drop an image here, or click to browse. ${IMAGE_UPLOAD_HINT}`}
          />
        </DropZone>
      ) : null}
      {showErrors && !previewUrl ? (
        <Text variant="bodySm" color="critical">
          Upload an image or paste its URL
        </Text>
      ) : null}
      <PlainField
        name={`content-image-url-${block.id}`}
        value={imageUrl}
        placeholder="Or paste an image URL"
        size="caption"
        onChange={(value) => onChange({ ...block, src: value }, false)}
        onBlur={(value) => onChange({ ...block, src: value.trim() }, true)}
      />
      <PlainField
        name={`content-image-caption-${block.id}`}
        value={block.caption ?? ''}
        placeholder="Add a caption..."
        size="caption"
        onChange={(value) => onChange({ ...block, caption: value }, false)}
        onBlur={(value) => onChange({ ...block, caption: value }, true)}
      />
    </figure>
  );
}

function ChartBlockEditor({
  block,
  options,
  onChange,
  onBlur,
}: {
  block: ChartBlock;
  options: ChartOption[];
  onChange: (block: ChartBlock) => void;
  onBlur: (block: ChartBlock) => void;
}) {
  return (
    <figure className="rounded-2 border-1 border-solid border-baseGraySlateSolid6 p-4">
      <div className="flex items-center gap-2">
        <IconChartBar size={16} className="shrink-0 text-baseGraySlateSolid9" />
        <div className="min-w-0 flex-1">
          <Combobox
            variant="bright"
            name={`content-chart-${block.id}`}
            label="Select a chart"
            labelHidden
            placeholder="Select a chart..."
            list={options.map((item) => ({
              label: item.name,
              value: item.id,
            }))}
            selectedValue={
              block.chartId
                ? [
                    {
                      label: block.chartName || block.chartId,
                      value: block.chartId,
                    },
                  ]
                : []
            }
            displaySelected
            onChange={(value) => {
              const selected = Array.isArray(value) ? value[0] : undefined;
              const match = options.find((item) => item.id === selected?.value);
              onBlur({
                ...block,
                chartId: selected?.value ?? '',
                chartName: selected?.label ?? '',
                chartKind: match?.kind,
              });
            }}
          />
        </div>
      </div>
      {block.chartId ? (
        <SelectedChartPreview
          chartId={block.chartId}
          chartKind={block.chartKind}
          chartName={block.chartName}
        />
      ) : (
        <div className="mt-3 flex h-32 items-center justify-center rounded-2 bg-baseGraySlateSolid2 px-4">
          <Text variant="bodySm" color="subdued">
            No chart selected yet.
          </Text>
        </div>
      )}
      <PlainField
        name={`content-chart-caption-${block.id}`}
        value={block.caption ?? ''}
        placeholder="Add a caption..."
        size="caption"
        onChange={(value) => onChange({ ...block, caption: value })}
        onBlur={(value) => onBlur({ ...block, caption: value })}
      />
    </figure>
  );
}

function fieldValue(event: FocusEvent | undefined, fallback: string) {
  const target = event?.currentTarget ?? event?.target;
  return target instanceof HTMLTextAreaElement ||
    target instanceof HTMLInputElement
    ? target.value
    : fallback;
}

function sizeHighlightFields(root: HTMLElement | null) {
  if (!root) return;
  root.querySelectorAll('textarea').forEach((area) => {
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight}px`;
  });
}

function HighlightBlockEditor({
  block,
  onChange,
  onBlur,
}: {
  block: HighlightBlock;
  onChange: (block: HighlightBlock) => void;
  onBlur: (block: HighlightBlock) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    sizeHighlightFields(rootRef.current);
  }, [block.title, block.body]);

  return (
    <div ref={rootRef} className={styles.highlightCard}>
      <div className={styles.highlightTitleField}>
        <TextField
          label="Highlight"
          labelHidden
          name={`highlight-title-${block.id}`}
          multiline
          align="center"
          value={block.title}
          placeholder="Key highlight, e.g. 32% reduction in maternal mortality"
          onChange={(value) => onChange({ ...block, title: value })}
          onBlur={(event) =>
            onBlur({ ...block, title: fieldValue(event, block.title) })
          }
        />
      </div>
      <div className={styles.highlightBodyField}>
        <TextField
          label="Supporting text"
          labelHidden
          name={`highlight-body-${block.id}`}
          multiline
          align="center"
          value={block.body}
          placeholder="Optional supporting text"
          onChange={(value) => onChange({ ...block, body: value })}
          onBlur={(event) =>
            onBlur({ ...block, body: fieldValue(event, block.body) })
          }
        />
      </div>
    </div>
  );
}

function LinkBlockEditor({
  block,
  onChange,
  onBlur,
}: {
  block: LinkBlock;
  onChange: (block: LinkBlock) => void;
  onBlur: (block: LinkBlock) => void;
}) {
  return (
    <div className="flex items-start gap-3 rounded-2 border-1 border-solid border-baseGraySlateSolid6 p-4">
      <IconExternalLink
        size={16}
        className="mt-1 shrink-0 text-baseGraySlateSolid9"
      />
      <div className="min-w-0 flex-1">
        <PlainField
          name={`link-label-${block.id}`}
          value={block.label}
          placeholder="Link label, e.g. Read the full report"
          size="label"
          onChange={(value) => onChange({ ...block, label: value })}
          onBlur={(value) => onBlur({ ...block, label: value })}
        />
        <PlainField
          name={`link-url-${block.id}`}
          value={block.url}
          placeholder="https://example.org/resource"
          size="mono"
          onChange={(value) => onChange({ ...block, url: value })}
          onBlur={(value) => onBlur({ ...block, url: value })}
        />
        <PlainField
          name={`link-description-${block.id}`}
          value={block.description ?? ''}
          placeholder="Optional description"
          size="caption"
          onChange={(value) => onChange({ ...block, description: value })}
          onBlur={(value) => onBlur({ ...block, description: value })}
        />
      </div>
    </div>
  );
}

function PlainField({
  name,
  value,
  placeholder,
  size,
  onChange,
  onBlur,
}: {
  name: string;
  value: string;
  placeholder: string;
  size?: 'heading' | 'support' | 'caption' | 'label' | 'mono';
  onChange: (value: string) => void;
  onBlur: (value: string) => void;
}) {
  const sizeClass =
    size === 'heading'
      ? styles.plainFieldHeading
      : size === 'support'
        ? styles.plainFieldSupport
        : size === 'caption'
          ? styles.plainFieldCaption
          : size === 'label'
            ? styles.plainFieldLabel
            : size === 'mono'
              ? styles.plainFieldMono
              : '';

  return (
    <input
      name={name}
      value={value}
      placeholder={placeholder}
      className={`${styles.plainField} ${sizeClass}`}
      onChange={(event) => onChange(event.target.value)}
      onBlur={(event) => onBlur(event.target.value)}
    />
  );
}
