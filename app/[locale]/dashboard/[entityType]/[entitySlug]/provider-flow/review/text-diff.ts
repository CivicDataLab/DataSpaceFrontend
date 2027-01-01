export interface DiffPart {
  text: string;
  changed: boolean;
}

// ponytail: LCS is quadratic; longer texts are shown as wholly replaced.
const MAX_CELLS = 4_000_000;

/** Which words of each side are not in the other, keeping the text as it was. */
export function diffText(
  before: string,
  after: string
): { before: DiffPart[]; after: DiffPart[] } {
  const a = before.split(/(\s+)/).filter(Boolean);
  const b = after.split(/(\s+)/).filter(Boolean);
  const keptA = new Set<number>();
  const keptB = new Set<number>();

  if (a.length * b.length <= MAX_CELLS) {
    const rows = Array.from(
      { length: a.length + 1 },
      () => new Uint32Array(b.length + 1)
    );
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        rows[i][j] =
          a[i] === b[j]
            ? rows[i + 1][j + 1] + 1
            : Math.max(rows[i + 1][j], rows[i][j + 1]);
      }
    }
    for (let i = 0, j = 0; i < a.length && j < b.length; ) {
      if (a[i] === b[j]) {
        keptA.add(i++);
        keptB.add(j++);
      } else if (rows[i + 1][j] >= rows[i][j + 1]) i++;
      else j++;
    }
  }

  const parts = (words: string[], kept: Set<number>): DiffPart[] =>
    words.reduce<DiffPart[]>((all, text, index) => {
      // Spaces are never marked on their own.
      const changed = !kept.has(index) && text.trim() !== '';
      const last = all[all.length - 1];
      if (last && last.changed === changed) last.text += text;
      else all.push({ text, changed });
      return all;
    }, []);

  return { before: parts(a, keptA), after: parts(b, keptB) };
}
