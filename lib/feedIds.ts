// Stable, unique RSS ids for changelog entries (used by /changelog/rss.xml).

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// One id per entry. Readers drop items whose id repeats, so a second entry on the same day was being lost. The list is
// newest first and new entries go on top, so the day's OLDEST entry (the last of that date in the list) keeps the bare
// date id it got when it shipped; entries added later that day add their title. Ids never move when entries are added.
export function feedIds(entries: { date: string; title: string }[]): string[] {
  const seen = new Set<string>();
  const ids: string[] = new Array(entries.length);
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    const base = `crux-changelog-${e.date}`;
    let id = seen.has(base) ? `${base}-${slug(e.title)}` : base;
    for (let n = 2; seen.has(id); n++) id = `${base}-${slug(e.title)}-${n}`;
    seen.add(base);
    seen.add(id);
    ids[i] = id;
  }
  return ids;
}
