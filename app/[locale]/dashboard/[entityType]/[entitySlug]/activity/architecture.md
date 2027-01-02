# Organisation activity log (frontend)

> Part of feature: org-activity · sibling: DataSpaceBackend (`organizationActivity*`, `activityLogEnabled`)

## Overview

Organisation admins see what every member did, past members included, and
download it as CSV. Every member is told that their actions are recorded.

## Submodule map

- `page.tsx`: `/dashboard/organization/<slug>/activity`. `?view=all` is the
  everyone log, `?member=<id>` one member's log, neither is the member list.
- `ActivityLog.tsx`: the table, filters, paging and CSV button, for both logs.
- `ActivityNotice.tsx`: the banner, shown by the dashboard layout.
- `activity.ts`: pure labels, filter building and row text (`activity.test.ts`).
- `use-activity.ts`: `useActivityLogEnabled()`.
- `queries.ts`: hand-typed documents.
- Elsewhere: sidebar item and banner (`../layout.tsx`), "View activity of" row
  action (`../admin/page.tsx`), privacy page paragraph.

## Flow

1. `activityLogEnabled` is asked in its own document with the `organization`
   header. Any failure counts as off, so a frontend ahead of the backend shows
   nothing new and breaks nothing.
2. The page needs both `canPublishHere` (the admin test Reviews uses) and the
   flag. Off means not found; a non-admin gets a plain refusal.
3. Member links push the URL, so Back and shared links work. The log is keyed by
   member, so filters and paging start over for each one.
4. Filters and search go to the server; a change returns to page one. Dates are
   sent as plain days with the browser's time zone: the server includes the
   whole end day.
5. Download CSV sends the same filter, saves the returned text, says so when it
   was cut short, and reloads the log because the export is itself an entry.

## Data model

None on the frontend. Downloads by outsiders arrive with no `memberId` and a
`count`; they show as "Outside the organisation" and never in a member's log.

## Indexing & performance

Offset paging, 10 rows by default. The member list is loaded whole and searched
in the browser.

## Security

The server decides who may read; the gates here only keep the menu honest.

## SDK impact

SDK: no, frontend only.

## Tests

- Helpers: labels, unknown values, filter building, outsider rows, times.
- Browser (CivicDataSpace-test, once deployed): admin sees the menu and logs;
  editor is refused; CSV downloads; banner dismisses and stays dismissed.
- Other layers: n/a, no server code.

## Visual checklist

Loading, empty, error and filled tables; the banner; 360px width with no page
sideways scroll.

## Limitations

- The dismissed banner is remembered per browser.
- Only the chosen member and the view are in the URL, not the filters.
