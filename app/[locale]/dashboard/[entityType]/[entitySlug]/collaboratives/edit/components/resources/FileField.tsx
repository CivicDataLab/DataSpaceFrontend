'use client';

import { Button, DropZone, FileCard, Icon, Text } from 'opub-ui';

import { Icons } from '@/components/icons';
import { formatFileSize } from '../../../../publications/model';

interface FileFieldProps {
  name: string;
  label: string;
  extensions: readonly string[];
  maxMegabytes: number;
  file: File | null;
  error?: string;
  disabled: boolean;
  onPick: (file: File | null) => void;
}

/** One file: a drop zone until something is picked, then the file's card. */
export function FileField({
  name,
  label,
  extensions,
  maxMegabytes,
  file,
  error,
  disabled,
  onPick,
}: FileFieldProps): React.ReactElement {
  return (
    <div data-invalid={error ? true : undefined}>
      {file ? (
        <div className="flex flex-col gap-2">
          <FileCard
            name={file.name.replace(/\.[^/.]+$/, '')}
            format={file.name.split('.').pop()?.toUpperCase() || 'FILE'}
            size={formatFileSize(file.size)}
            uploadedAt="—"
            originalName={file.name}
            status={error ? 'error' : 'ready'}
            onDelete={() => onPick(null)}
          />
          {error ? (
            <div role="alert">
              <Text variant="bodySm" color="critical" breakWord>
                {error}
              </Text>
            </div>
          ) : null}
        </div>
      ) : (
        <DropZone
          name={name}
          label={label}
          labelHidden
          accept={extensions.map((type) => `.${type}`).join(',')}
          allowMultiple={false}
          disabled={disabled}
          error={error}
          onDrop={(files) => {
            // Also takes a file the drop zone would refuse, to say why.
            if (files[0]) onPick(files[0]);
          }}
        >
          <div className="flex flex-col items-center gap-3 bg-baseGraySlateSolid2 px-4 py-8 text-center">
            <Icon source={Icons.dropzone} size={36} color="subdued" />
            <Text fontWeight="medium">
              Drag and drop a file here, or click to browse.
            </Text>
            <Text variant="bodySm" color="subdued">
              Supported file types:
            </Text>
            <div className="flex flex-wrap justify-center gap-2">
              {extensions.map((type) => (
                <span
                  key={type}
                  className="rounded-full border-1 border-solid border-baseGraySlateSolid8 bg-baseGraySlateSolid3 px-2 text-75"
                >
                  {type.toUpperCase()}
                </span>
              ))}
            </div>
            <Button
              kind="secondary"
              className="rounded-2 border-1 border-solid border-baseGraySlateSolid8 bg-white text-[var(--base-default)]"
              disabled={disabled}
            >
              Browse File
            </Button>
            <Text variant="bodySm" color="subdued">
              Maximum file size limit: {maxMegabytes}MB
            </Text>
          </div>
        </DropZone>
      )}
    </div>
  );
}
