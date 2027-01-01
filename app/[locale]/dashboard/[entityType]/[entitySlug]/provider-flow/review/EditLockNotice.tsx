'use client';

import { Text } from 'opub-ui';

/** Said above a wizard that this person can read but not change. */
export function EditLockNotice({
  lock,
  noun,
}: {
  lock: 'published' | 'pending' | null;
  noun: string;
}) {
  if (!lock) return null;
  return (
    <div role="alert" className="mx-4 mt-4 rounded-2 bg-surfaceWarning p-4">
      <Text>
        {lock === 'published'
          ? `This ${noun} is published. Only an organisation admin can change it, so your edits will not be saved.`
          : `This ${noun} is in review, so your edits will not be saved. Withdraw it from the Review step to change it.`}
      </Text>
    </div>
  );
}
