import { useEffect, type ReactNode } from 'react';
import { useIsClient } from 'usehooks-ts';

/**
 * opub-ui puts the menus of Select and Combobox on the page, outside the
 * drawer. The drawer hides what is already there from screen readers, so the
 * fields, and with them their menus, have to come right after it.
 */
export function AfterOpening({ children }: { children: ReactNode }): ReactNode {
  return useIsClient() ? children : null;
}

/**
 * The drawer's focus trap takes the focus back from a Select's menu at once, so
 * no option could be picked with the keyboard. The trap listens on the
 * document: focus moving into a menu stops one level below.
 */
function letFocusIn(event: FocusEvent): void {
  const next = event.type === 'focusin' ? event.target : event.relatedTarget;
  if (
    next instanceof Element &&
    next.closest('[class*="Select-module_Popover__"]')
  ) {
    event.stopPropagation();
  }
}

/** The drawer marks Escape as handled, and an open menu then ignores it. */
function closeOnEscape(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return;
  document
    .querySelector<HTMLElement>(
      'button[role="combobox"][aria-expanded="true"], button[data-opened="true"]'
    )
    ?.click();
}

/** Makes the menus of the fields in an open drawer work with the keyboard. */
export function useFieldMenus(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    const { body } = document;
    body.addEventListener('focusin', letFocusIn);
    body.addEventListener('focusout', letFocusIn);
    body.addEventListener('keydown', closeOnEscape);
    return () => {
      body.removeEventListener('focusin', letFocusIn);
      body.removeEventListener('focusout', letFocusIn);
      body.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);
}
