// The changelog as an RSS feed (/changelog/rss.xml): outside research sites (HEY Research Lab and the like) read it
// as dated proof of shipping. Built from the same entries as /changelog, so it never drifts from the page.
import { CHANGELOG } from "@/lib/changelog";
import { SITE_URL, X_URL } from "@/lib/site";
import { feedIds } from "@/lib/feedIds";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function GET() {
  const ids = feedIds(CHANGELOG);
  const items = CHANGELOG.map((e, idx) => {
    const link = `${SITE_URL}/changelog#${e.date}`;
    const body = `<ul>${e.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
    return [
      "<item>",
      `<title>${esc(e.title)}</title>`,
      `<link>${link}</link>`,
      `<guid isPermaLink="false">${ids[idx]}</guid>`,
      `<pubDate>${new Date(`${e.date}T12:00:00Z`).toUTCString()}</pubDate>`,
      `<description>${esc(body)}</description>`,
      "</item>",
    ].join("");
  }).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>Crux changelog</title>
<link>${SITE_URL}/changelog</link>
<atom:link href="${SITE_URL}/changelog/rss.xml" rel="self" type="application/rss+xml"/>
<description>What shipped on Crux, by date. Contracts: ${SITE_URL}/security. X: ${X_URL}</description>
<language>en</language>
${items}
</channel>
</rss>
`;
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
