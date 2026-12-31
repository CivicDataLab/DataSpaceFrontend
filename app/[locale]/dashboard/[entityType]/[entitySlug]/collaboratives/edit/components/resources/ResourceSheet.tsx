'use client';

import type { ReactNode } from 'react';
import { IconX } from '@tabler/icons-react';
import { Button, IconButton, Sheet, Text } from 'opub-ui';

import { AfterOpening, useFieldMenus } from './field-menus';
import styles from './resource-sheet.module.scss';

/** A Select or Combobox menu that is open handles Escape and outside clicks. */
function fieldMenuIsOpen(): boolean {
  return Array.from(
    document.querySelectorAll(
      '[class*="Select-module_Popover__"], [class*="Combobox-module_Popover__"]'
    )
  ).some((node) => node instanceof HTMLElement && !node.hidden);
}

export interface ResourceSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  intro: string;
  /** Blocks closing while a save is running. */
  busy?: boolean;
  /** Leave out for a drawer without a footer, such as the list of choices. */
  submitLabel?: string;
  onSubmit?: () => void;
  children: ReactNode;
}

/** The drawer every Add Resource screen uses: header, scrolling body, footer. */
export function ResourceSheet({
  open,
  onClose,
  title,
  intro,
  busy = false,
  submitLabel,
  onSubmit,
  children,
}: ResourceSheetProps): React.ReactElement {
  useFieldMenus(open);

  const close = (): void => {
    if (!busy) onClose();
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && !fieldMenuIsOpen()) close();
      }}
    >
      <Sheet.Content
        side="right"
        size="wide"
        title={title}
        className={`flex !h-[100svh] !max-h-[100svh] flex-col !overflow-hidden p-0 ${styles.sheet} ${submitLabel ? styles.form : ''}`}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b-1 border-solid border-baseGraySlateSolid6 px-6 py-4">
          <div className="min-w-0">
            <Text
              variant="headingMd"
              as="h2"
              className="text-[var(--blue-primary-color)]"
            >
              {title}
            </Text>
            <Text variant="bodyMd" as="p" color="subdued">
              {intro}
            </Text>
          </div>
          <IconButton size="slim" icon={IconX} onClick={close} disabled={busy}>
            Close
          </IconButton>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          <AfterOpening>{children}</AfterOpening>
        </div>

        {submitLabel ? (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t-1 border-solid border-baseGraySlateSolid6 px-6 py-4">
            <Button kind="tertiary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button
              kind="primary"
              className="rounded-2 bg-[var(--blue-primary-color)] text-white hover:bg-[var(--blue-primary-text)]"
              onClick={onSubmit}
              loading={busy}
            >
              {submitLabel}
            </Button>
          </div>
        ) : null}
      </Sheet.Content>
    </Sheet>
  );
}
