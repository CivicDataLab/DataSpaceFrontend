'use client';


import { ReactNode, useEffect, useRef } from 'react';
import { useStepperStep } from 'opub-ui';

// Moves focus to the field of the first error message, so keyboard and
// screen reader users land on it; focus also brings it into view.
export function focusFirstError(container: HTMLElement | null | undefined) {
  const firstError = container?.querySelector<HTMLElement>('[id$="-error"]');
  if (!firstError) return;
  const field =
    container?.querySelector<HTMLElement>(
      `[aria-describedby~="${CSS.escape(firstError.id)}"]`
    ) ?? document.getElementById(firstError.id.replace(/-error$/, ''));

  const target = field ?? firstError;
  const { top, bottom } = target.getBoundingClientRect();
  if (top < 0 || bottom > window.innerHeight) {
    target.scrollIntoView({ block: 'center' });
  }

  field?.focus({ preventScroll: true });
  // A group (fieldset) cannot take focus itself: focus its first control.
  if (field && document.activeElement !== field) {
    field
      .querySelector<HTMLElement>('input, select, textarea, button')
      ?.focus({ preventScroll: true });
  }
}

export function StepErrorSync({
  setStepShowErrors,
}: {
  setStepShowErrors: (show: boolean) => void;
}) {
  const { showErrors } = useStepperStep();
  const markerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    setStepShowErrors(showErrors);
    if (!showErrors) return;
    // Wait one tick so React has rendered the messages before we look.
    const timer = window.setTimeout(() =>
      focusFirstError(markerRef.current?.parentElement)
    );
    return () => window.clearTimeout(timer);
  }, [showErrors, setStepShowErrors]);

  return <span ref={markerRef} hidden />;
}

export function wizardStepContent(
  isActive: boolean,
  children: ReactNode,
  setStepShowErrors: (show: boolean) => void
) {
  if (!isActive) return null;
  return (
    <>
      <StepErrorSync setStepShowErrors={setStepShowErrors} />
      {children}
    </>
  );
}
