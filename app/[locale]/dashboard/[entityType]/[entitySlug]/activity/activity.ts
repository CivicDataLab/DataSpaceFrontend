// Pure logic of the activity log. No runtime imports, so `node --test` can load it.
import type { FilterField } from 'opub-ui';

const ACTIONS = {
  CREATE: 'Created',
  EDIT: 'Edited',
  SUBMIT: 'Submitted for review',
  WITHDRAW: 'Withdrew from review',
  APPROVE: 'Approved',
  SEND_BACK: 'Sent back',
  PUBLISH: 'Published',
  UNPUBLISH: 'Unpublished',
  UNPUBLISH_REQUEST: 'Asked to unpublish',
  DELETE: 'Deleted',
  DOWNLOAD: 'Downloaded',
  MEMBER_ADD: 'Added a member',
  MEMBER_ROLE: 'Changed a member’s role',
  MEMBER_REMOVE: 'Removed a member',
  EXPORT: 'Exported the log',
};

const ITEM_TYPES = {
  DATASET: 'Dataset',
  PROMPT_DATASET: 'Prompt dataset',
  USE_CASE: 'Use case',
  COLLABORATIVE: 'Collaborative',
  PUBLICATION: 'Publication',
  CHART: 'Chart',
  CHART_IMAGE: 'Chart image',
  EVENT: 'Event',
  AI_MODEL: 'AI model',
  ORGANIZATION: 'Organisation',
  MEMBER: 'Member',
  ACTIVITY_LOG: 'Activity log',
};

export const EMPTY = '—';
export const OUTSIDER = 'Outside the organisation';

export type ActivityRow = {
  id: string;
  createdAt: string;
  memberId?: string | null;
  memberName?: string | null;
  action: string;
  itemType?: string | null;
  itemId?: string | null;
  itemName?: string | null;
  changedFields?: string[] | null;
  count?: number | null;
};

export type ActivityFilter = {
  memberId?: string;
  actions?: string[];
  itemTypes?: string[];
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  timezone: string;
};

/** `SOME_KEY` or `someKey` as words, for values this build does not know. */
function words(value: string) {
  const text = value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .toLowerCase()
    .trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const label = (labels: Record<string, string>, value?: string | null) =>
  value ? (labels[value] ?? words(value)) : EMPTY;

export const actionLabel = (value?: string | null) => label(ACTIONS, value);
export const itemTypeLabel = (value?: string | null) =>
  label(ITEM_TYPES, value);

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, text]) => ({ value, label: text }));

export const actionOptions = options(ACTIONS);
export const itemTypeOptions = options(ITEM_TYPES);

/** The table's filters as the API's. Empty ones are left out. */
export function toActivityFilter({
  filters,
  search,
  memberId,
  timezone,
}: {
  filters: FilterField[];
  search: string;
  memberId?: string | null;
  timezone: string;
}): ActivityFilter {
  const value = (field: string, condition?: string) =>
    filters
      .find(
        (filter) =>
          filter.field === field &&
          (!condition || filter.condition === condition)
      )
      ?.value.trim() || undefined;
  const list = (field: string) => value(field)?.split(',').filter(Boolean);

  const filter: ActivityFilter = {
    memberId: memberId || undefined,
    actions: list('action'),
    itemTypes: list('itemType'),
    dateFrom: value('createdAt', 'gte'),
    dateTo: value('createdAt', 'lte'),
    search: search.trim() || undefined,
    timezone,
  };
  return JSON.parse(JSON.stringify(filter)) as ActivityFilter;
}

export function formatWhen(value?: string | null, timeZone?: string) {
  if (!value) return EMPTY;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return EMPTY;
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });
}

export function toTableRow(row: ActivityRow) {
  const count = row.count ?? 1;
  const action = actionLabel(row.action);
  return {
    id: row.id,
    createdAt: formatWhen(row.createdAt),
    memberId: row.memberId ?? null,
    member: row.memberId ? row.memberName || EMPTY : OUTSIDER,
    action: count > 1 ? `${action} (${count} times)` : action,
    itemType: itemTypeLabel(row.itemType),
    item: row.itemName || EMPTY,
    changed: row.changedFields?.map(words).join(', ') || EMPTY,
  };
}

export type ActivityTableRow = ReturnType<typeof toTableRow>;

export const truncatedMessage = (rowCount: number) =>
  `The file holds only the first ${rowCount} rows. Narrow the filters to get the rest.`;

export const noticeKey = (userId: string, slug: string) =>
  `activity-notice:${userId}:${slug}`;
