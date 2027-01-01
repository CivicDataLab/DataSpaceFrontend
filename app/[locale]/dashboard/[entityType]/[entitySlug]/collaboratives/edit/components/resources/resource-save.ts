import { mutationMessage } from '../../../../events/model.ts';

type Envelope<TData> = Parameters<typeof mutationMessage>[0] & {
  data?: TData | null;
};

/** Rejects with the backend's message unless the mutation says it worked. */
export function requireSuccess<TData>(
  payload: Envelope<TData> | null | undefined,
  fallback: string
): TData | null | undefined {
  if (!payload?.success) {
    throw new Error(mutationMessage(payload, fallback) ?? fallback);
  }
  return payload.data;
}

/** Same check for mutations that answer with the item or a list of messages. */
export function requireItemId(
  result: object | null | undefined,
  fallback: string
): string {
  if (result && 'id' in result && result.id) return String(result.id);
  const messages =
    result && 'messages' in result && Array.isArray(result.messages)
      ? (result.messages as Array<{ message?: string }>)
      : [];
  throw new Error(messages[0]?.message || fallback);
}
