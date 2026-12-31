/**
 * Lets `node --test` load app modules: teaches Node the "@/" paths from
 * tsconfig.json. Import this first, then `await import()` the module to test.
 * Plain JavaScript because the installed @types/node has no `registerHooks`.
 */
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (!specifier.startsWith('@/')) return nextResolve(specifier, context);
    const base = new URL(specifier.slice(2), root).href;
    const file = [`${base}.ts`, `${base}.tsx`].find((url) =>
      existsSync(fileURLToPath(url))
    );
    return nextResolve(file ?? base, context);
  },
});
