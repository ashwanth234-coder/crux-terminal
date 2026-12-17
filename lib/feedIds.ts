// Stable, unique RSS ids for changelog entries (used by /changelog/rss.xml).

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// One id per entry. Readers drop items whose id repeats, so a second entry on the same day was being lost. The first
// entry of a day keeps the bare date id it has always had (readers already know it); later ones add their title.
export function feedIds(entries: { date: string; title: string }[]): string[] {
  const seen = new Set<string>();
  return entries.map((e) => {
    const base = `crux-changelog-${e.date}`;
    let id = seen.has(base) ? `${base}-${slug(e.title)}` : base;
    for (let n = 2; seen.has(id); n++) id = `${base}-${slug(e.title)}-${n}`;
    seen.add(base);
    seen.add(id);
    return id;
  });
}
