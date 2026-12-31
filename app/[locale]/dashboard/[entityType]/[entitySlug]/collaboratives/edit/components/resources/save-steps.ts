/**
 * Runs the calls behind "create, publish and connect" in order.
 *
 * A step that already worked is skipped on the next try, unless the values it
 * sends have changed. So Retry carries on from the call that failed and never
 * creates or publishes the same item twice.
 */
export interface SaveStep {
  name: string;
  /** The values this step sends, as text. A changed value runs it again. */
  input?: string;
  run: () => Promise<void>;
}

/** Steps that worked, with the values they sent. Keep it for the whole drawer. */
export type FinishedSteps = Map<string, string>;

export async function runSaveSteps(
  steps: SaveStep[],
  finished: FinishedSteps
): Promise<void> {
  for (const step of steps) {
    const input = step.input ?? '';
    if (finished.get(step.name) === input) continue;
    await step.run();
    finished.set(step.name, input);
  }
}
