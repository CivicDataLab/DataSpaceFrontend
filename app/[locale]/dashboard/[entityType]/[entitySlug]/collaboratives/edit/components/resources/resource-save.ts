import { mutationMessage } from '../../../../events/model.ts';
import type { FinishedSteps, SaveStep } from './save-steps';

/** What one open drawer has created so far. */
export interface SaveSession {
  id: string;
  finished: FinishedSteps;
  /** Publish or connect got no clear answer, so it may have worked. */
  unsure: boolean;
}

export function newSession(): SaveSession {
  return { id: '', finished: new Map(), unsure: false };
}

interface ResourceCalls<TInput> {
  create: (input: TInput) => Promise<string>;
  update: (id: string, input: TInput) => Promise<void>;
  publish: (id: string) => Promise<void>;
  connect: (id: string) => Promise<void>;
}

/**
 * Save order for a publication or an event: create, fill, publish, connect.
 * Creating already sends every field, so the update only runs when the person
 * changed something before pressing Retry.
 */
export function publishFirstSteps<TInput>(
  session: SaveSession,
  input: TInput,
  calls: ResourceCalls<TInput>,
  beforePublish: SaveStep[] = []
): SaveStep[] {
  const details = JSON.stringify(input);
  return [
    {
      name: 'create',
      run: async () => {
        session.id = await calls.create(input);
        session.finished.set('details', details);
      },
    },
    {
      name: 'details',
      input: details,
      run: () => calls.update(session.id, input),
    },
    ...beforePublish,
    { name: 'publish', run: () => calls.publish(session.id) },
    { name: 'connect', run: () => calls.connect(session.id) },
  ];
}

function responseOf(error: unknown) {
  return typeof error === 'object' && error !== null && 'response' in error
    ? (error.response as {
        status?: number;
        errors?: Array<{ message?: string }>;
      } | null)
    : null;
}

/** No answer from the backend itself: the network or a gateway failed. */
function isLostReply(error: unknown): boolean {
  const response = responseOf(error);
  return response ? response.status !== 200 : error instanceof TypeError;
}

/** Call it when a save fails, so closing knows if the item may be public. */
export function noteFailure(
  session: SaveSession,
  steps: SaveStep[],
  error: unknown
): void {
  const failed = steps.find(
    (step) => session.finished.get(step.name) !== (step.input ?? '')
  )?.name;
  if ((failed === 'publish' || failed === 'connect') && isLostReply(error)) {
    session.unsure = true;
  }
}

/** Only a draft that is surely neither public nor connected may be deleted. */
export function canDeleteDraft(session: SaveSession): boolean {
  return (
    session.id !== '' &&
    !session.unsure &&
    !session.finished.has('publish') &&
    !session.finished.has('connect')
  );
}

/**
 * The backend's own message. `error.message` of a graphql-request error also
 * holds the whole request and response, so it is never shown.
 */
export function failureMessage(error: unknown, fallback: string): string {
  if (isLostReply(error)) return fallback;
  const response = responseOf(error);
  if (response) return response.errors?.[0]?.message?.trim() || fallback;
  return (error instanceof Error && error.message.trim()) || fallback;
}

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
