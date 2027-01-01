'use client';

import { useEffect, useRef, useState } from 'react';
import { Sheet, Spinner } from 'opub-ui';

import { isFlowPath } from '../../../../provider-flow/embed';
import styles from './resource-sheet.module.scss';

interface FlowDrawerProps {
  /** Names the drawer for screen readers; the editor inside shows its own. */
  title: string;
  /** The editor to show, once the item it edits exists. */
  src: string | null;
  /** Given the editor's last address, which names a publication made in it. */
  onClose: (lastPath: string) => void;
}

/**
 * An item's own editor in the Add Resource drawer. It is the real page in a
 * frame, so its steps, checks and buttons are the same, and it lays itself out
 * for the drawer's width. Leaving the editor closes the drawer.
 */
export function FlowDrawer({
  title,
  src,
  onClose,
}: FlowDrawerProps): React.ReactElement {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const close = useRef(onClose);
  const lastPath = useRef('');

  useEffect(() => {
    close.current = onClose;
  });

  // The pages move without reloading, so the frame has to be watched.
  useEffect(() => {
    if (!loaded) return;
    const timer = window.setInterval(() => {
      let path = '';
      try {
        path = frame.current?.contentWindow?.location.pathname ?? '';
      } catch {
        // An error page of the browser's own cannot be read.
      }
      if (isFlowPath(path)) {
        lastPath.current = path;
        return;
      }
      window.clearInterval(timer);
      close.current(lastPath.current);
    }, 200);
    return () => window.clearInterval(timer);
  }, [loaded]);

  return (
    <Sheet open onOpenChange={(open) => !open && onClose(lastPath.current)}>
      <Sheet.Content
        side="right"
        size="wide"
        title={title}
        className={`!h-[100svh] !max-h-[100svh] !overflow-hidden p-0 ${styles.sheet}`}
      >
        {loaded ? null : (
          <div className="absolute inset-0 flex items-center justify-center">
            <Spinner />
          </div>
        )}
        {src ? (
          <iframe
            ref={frame}
            src={src}
            title={title}
            onLoad={() => setLoaded(true)}
            className="border-0 relative h-full w-full"
          />
        ) : null}
      </Sheet.Content>
    </Sheet>
  );
}
