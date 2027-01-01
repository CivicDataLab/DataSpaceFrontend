'use client';

import { useState } from 'react';
import Link from 'next/link';
import { IconX } from '@tabler/icons-react';
import { Text } from 'opub-ui';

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
      <button
        type="button"
        aria-label="Dismiss"
        className="border-0 shrink-0 cursor-pointer bg-transparent p-1"
        onClick={() => {
          try {
            localStorage.setItem(key, '1');
          } catch {
            // Hidden for this visit only.
          }
          setHidden(true);
        }}
      >
        <IconX size={18} />
      </button>
    </div>
  );
}
