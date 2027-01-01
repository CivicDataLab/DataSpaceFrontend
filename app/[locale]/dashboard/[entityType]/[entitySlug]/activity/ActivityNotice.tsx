'use client';

import { useState } from 'react';
import Link from 'next/link';
import { IconX } from '@tabler/icons-react';
import { IconButton, Text } from 'opub-ui';

import { noticeKey } from './activity';

// localStorage throws where site data is blocked; the notice then just returns.
function dismissed(key: string) {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

/** Tells every member that their actions are recorded. */
export default function ActivityNotice({
  userId,
  slug,
}: {
  userId: string;
  slug: string;
}) {
  const key = noticeKey(userId, slug);
  const [hidden, setHidden] = useState(() => dismissed(key));
  if (hidden) return null;

  return (
    <div
      role="note"
      className="mb-3 flex items-start justify-between gap-3 rounded-2 bg-surfaceSubdued p-3 md:mt-5 lg:mt-2"
    >
      <Text variant="bodyMd">
        Your actions in this organisation are recorded. Its admins can see them
        for 12 months.{' '}
        <Link href="/privacy" className="underline">
          Privacy Policy
        </Link>
      </Text>
      <IconButton
        className="shrink-0"
        size="slim"
        icon={IconX}
        aria-label="Dismiss"
        onClick={() => {
          try {
            localStorage.setItem(key, '1');
          } catch {
            // Hidden for this visit only.
          }
          setHidden(true);
        }}
      >
        Dismiss
      </IconButton>
    </div>
  );
}
