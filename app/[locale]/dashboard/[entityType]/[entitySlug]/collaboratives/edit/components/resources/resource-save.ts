import { mutationMessage } from '../../../../events/model.ts';
import { errorMessage } from '../../collaborative-summary.ts';
import type { FinishedSteps, SaveStep } from './save-steps';

/** What one open drawer has created so far. */
export interface SaveSession {
  id: string;
  finished: FinishedSteps;
  /** It may be public or connected by now, so closing must not delete it. */
  keep: boolean;
}

export function newSession(): SaveSession {
  return { id: '', finished: new Map(), keep: false };
}

interface ResourceCalls<TInput> {
  create: (input: TInput) => Promise<string>;
  update: (id: string, input: TInput) => Promise<void>;
  publish: (id: string) => Promise<void>;
  connect: (id: string) => Promise<void>;
  /** Given to someone who may not publish: it replaces publish, after connect. */
  submit?: (id: string) => Promise<void>;
}

/**
 * Save order for a publication or an event: create, fill, publish, connect.
 * Creating already sends every field, so the update only runs when the person
 * changed something before pressing Retry.
 *
 * With `calls.submit`, the order is create, fill, connect, submit for review.
 */
export function publishFirstSteps<TInput>(
  session: SaveSession,
  input: TInput,
  calls: ResourceCalls<TInput>,
  beforePublish: SaveStep[] = []
): SaveStep[] {
  const details = JSON.stringify(input);
  const { submit } = calls;
  const publish: SaveStep = {
    name: 'publish',
    run: async () => {
      try {
        await calls.publish(session.id);
      } catch (error: unknown) {
        if (isLostReply(error)) session.keep = true;
        throw error;
      }
    },
  };
  const connect = connectStep(session, calls.connect);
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
    ...(submit
      ? [connect, { name: 'submit', run: () => submit(session.id) }]
      : [publish, connect]),
  ];
}

/** The network, a gateway or a timeout failed, so the backend said nothing. */
function isLostReply(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const { errors } = (error.response ?? {}) as {
      errors?: Array<{ message?: string }>;
    };
    return !errors?.[0]?.message?.trim();
  }
  return error instanceof TypeError || error instanceof DOMException;
}

/** Trying to connect is enough to keep the item: a lost call may have worked. */
export function connectStep(
  session: SaveSession,
  connect: (id: string) => Promise<void>
): SaveStep {
  return {
    name: 'connect',
    run: () => {
      session.keep = true;
      return connect(session.id);
    },
  };
}

/** Only a draft that is surely neither public nor connected may be deleted. */
export function canDeleteDraft(session: SaveSession): boolean {
  return session.id !== '' && !session.keep;
}

/** What the backend said, or the fallback when it did not answer. */
export function failureMessage(error: unknown, fallback: string): string {
  return isLostReply(error) ? fallback : errorMessage(error, fallback);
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
