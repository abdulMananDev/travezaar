/**
 * Finds proper names in drafted prose that nothing in the brief or library
 * accounts for — an invented hotel usually hides in a sentence, not in the
 * hotel field. This is a heuristic on capitalisation: it flags for the agent
 * to check, it never deletes, and it can miss a name written in lower case.
 */
const VENUE =
  /^(hotel|resort|palace|villa|villas|inn|lodge|camp|houseboat|homestay|hostel|retreat|spa|restaurant|cafe|café)$/i;

/** Words that are often capitalised without naming anything. */
const GENERIC = new Set(
  `a an the and or of to in at on by for from with your you our we this that after before
  day days night morning afternoon evening noon midday lunch dinner breakfast meal meals tea
  arrival arrive departure depart check checkout checkin transfer transfers airport station
  leisure free time rest relax explore visit enjoy return head travel drive private car guide
  monday tuesday wednesday thursday friday saturday sunday january february march april may
  june july august september october november december i`.split(/\s+/),
);

const WORD = /[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu;
const isCapital = (w: string) => /^\p{Lu}/u.test(w);
const fold = (w: string) =>
  w.toLowerCase().replace(/['’]s$/, "").replace(/’/g, "'");

export function buildVocabulary(sources: (string | null | undefined)[]): Set<string> {
  const words = new Set<string>();
  for (const s of sources) {
    for (const [w] of (s ?? "").matchAll(WORD)) words.add(fold(w));
  }
  return words;
}

export function findUnknownNames(text: string, vocabulary: Set<string>): string[] {
  const isKnown = (word: string) => {
    const w = fold(word);
    if (GENERIC.has(w) || VENUE.test(w) || vocabulary.has(w)) return true;
    // "Kashmiri" is accounted for by "Kashmir".
    return [3, 2, 1].some((n) => w.length - n >= 4 && vocabulary.has(w.slice(0, -n)));
  };

  const found: string[] = [];
  for (const sentence of text.split(/[.!?:;\n]+/)) {
    const words = [...sentence.matchAll(WORD)].map((m) => ({
      text: m[0],
      start: m.index,
      end: m.index + m[0].length,
    }));
    if (words.length === 0) continue;

    // In Title Case everything is capitalised, so only a venue word is a signal.
    const long = words.filter((w) => w.text.length > 3);
    const titleCase = long.length > 1 && long.every((w) => isCapital(w.text));

    let run: typeof words = [];
    const flush = () => {
      if (run.length >= 2) {
        const hasVenue = run.some((w) => VENUE.test(w.text));
        const unknown = run.some(
          (w) =>
            !isKnown(w.text) &&
            // A sentence's first word is capitalised regardless.
            (w !== words[0] || hasVenue),
        );
        if (unknown && (hasVenue || !titleCase)) {
          // Drop leading verbs etc. so the note names the name.
          while (run.length > 2 && GENERIC.has(fold(run[0].text))) run.shift();
          found.push(sentence.slice(run[0].start, run[run.length - 1].end));
        }
      }
      run = [];
    };

    for (const word of words) {
      const previous = run[run.length - 1];
      const adjacent =
        !previous || /^\s+$/.test(sentence.slice(previous.end, word.start));
      if (!adjacent) flush();
      if (isCapital(word.text)) run.push(word);
      else flush();
    }
    flush();
  }
  return [...new Set(found)];
}
