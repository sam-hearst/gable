// Pulls current NYC sublets from other sublet sites into
// src/content/external-listings.json, which /search shows next to student
// listings with the source's logo and a link back to the original post.
//
//   npm run import-listings            # every source
//   npm run import-listings -- craigslist
//
// Run it, check the diff, commit the JSON. Only sites whose robots.txt lets
// any crawler read these pages are here (checked 2026-11-30); re-check before
// adding a site. We keep the facts search needs, one photo URL (shown from
// the source, not copied) and the link. No descriptions, no lister names or
// contact details.
//
// Polite by design: one request at a time, a pause between requests, an
// honest user agent, and a cap per source.

import { gunzipSync } from "node:zlib";
import { readFile, writeFile } from "node:fs/promises";

const OUT = new URL("../src/content/external-listings.json", import.meta.url);
const UA = "GableBot/0.1 (+https://www.gable.fit; sublet search for students)";
const PAUSE_MS = 1500;
const MAX_PER_SOURCE = 60;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, { binary = false } = {}) {
  const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow" });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return binary ? Buffer.from(await res.arrayBuffer()) : res.text();
}

const decode = (s) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
const clean = (s) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const dollars = (s) => (s ? Number(s.replace(/[$,]/g, "")) || null : null);

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// "Dec 08, 2026" or "jan 1, 2027" -> "2026-12-08". A date with no year is the
// next time that day comes round.
function isoDate(text) {
  const m = text?.toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]);
  const day = Number(m[2]);
  let year = m[3] ? Number(m[3]) : new Date().getFullYear();
  if (!m[3] && new Date(Date.UTC(year, month, day)) < Date.now() - 30 * 86_400_000) year += 1;
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Dates people put in titles: "Dec 22nd - Jan 3rd", "DEC 15-31", "Dec–Apr",
// "Dec1st*til March 31st", "available 12/8". Returns { from, to }, either null.
const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const DAY_NO = "(\\d{1,2})(?:st|nd|rd|th)?";
const lastOf = (iso) => {
  const [y, m] = iso.split("-").map(Number);
  return `${iso.slice(0, 8)}${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};
const nextYear = (iso) => `${Number(iso.slice(0, 4)) + 1}${iso.slice(4)}`;
export function titleDates(title) {
  const t = title.toLowerCase();
  const range = t.match(
    new RegExp(`\\b${MONTH}\\s*${DAY_NO}?[^a-z0-9]{0,3}(?:-|–|—|to|til|till|until|through|thru)[^a-z0-9]{0,3}(?:${MONTH}\\s*)?${DAY_NO}?\\b`),
  );
  if (range) {
    const [, m1, d1, m2, d2] = range;
    const from = isoDate(`${m1} ${d1 ?? 1}`);
    let to = m2 ? isoDate(`${m2} ${d2 ?? 1}`) : d2 ? isoDate(`${m1} ${d2}`) : null;
    if (to && m2 && !d2) to = lastOf(to);
    if (from && to && to < from) to = nextYear(to);
    if (from && (to || !m2)) return { from, to };
  }
  const single = t.match(new RegExp(`\\b${MONTH}\\s*${DAY_NO}\\b`)) ?? t.match(/\bavailable (?:on )?(\d{1,2})\/(\d{1,2})\b/);
  if (single) {
    const from = /\d/.test(single[1]) ? isoDate(`${MONTHS[Number(single[1]) - 1]} ${single[2]}`) : isoDate(`${single[1]} ${single[2]}`);
    return { from, to: null };
  }
  return { from: null, to: null };
}

// Posts we leave out, and why. Brokers advertising "no broker fee" units,
// listing codes and l33t-speak titles aren't student sublets; a stay shorter
// than a month makes its "monthly" price wrong; a post with no dates or no
// photo can't be searched or judged from a card.
const skipped = {};
function isDud({ title, from, to, photo }) {
  const why = /\bbroker|price reduced|just listed/i.test(title)
    ? "broker ad"
    : /\b[A-Z]{2,3}-?\d{3,}[A-Z]*\b|[a-z]![a-z]|\/mnth\b/i.test(title)
      ? "listing code or spam title"
      : !photo
        ? "no photo"
        : !from
          ? "no dates"
          : /\bholidays?\b|christmas|\bnye\b|\bnew years?\b/i.test(title) ||
              (to && Date.parse(to) - Date.parse(from) < 28 * 86_400_000)
            ? "shorter than a month"
            : null;
  if (why) skipped[why] = (skipped[why] ?? 0) + 1;
  return Boolean(why);
}

// ---------- Leasebreak (NYC rentals between 1 and 12 months) ----------
// robots.txt: "User-agent: * / Allow: /". Listing pages come from its sitemap;
// the highest IDs are the newest posts.

async function leasebreak() {
  const xml = gunzipSync(await get("https://www.leasebreak.com/sitemaps/sitemap_listings_0.xml.gz", { binary: true })).toString();
  const urls = [...xml.matchAll(/<loc>(https:\/\/www\.leasebreak\.com\/short-term-rental-details\/(\d+)\/[^<]+)<\/loc>/g)]
    .map((m) => ({ url: m[1], id: Number(m[2]) }))
    .sort((a, b) => b.id - a.id);

  const out = [];
  for (const { url, id } of urls) {
    if (out.length >= MAX_PER_SOURCE) break;
    await sleep(PAUSE_MS);
    let html;
    try {
      html = await get(url);
    } catch (e) {
      console.warn(`  leasebreak ${id}: ${e.message}`);
      continue;
    }
    const text = decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, "\n"))
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const after = (label) => {
      const i = text.findIndex((l) => l.toLowerCase().startsWith(label.toLowerCase()));
      return i >= 0 ? text[i + 1] : null;
    };
    const place = html.match(/>\s*([^<>]+?),\s*(Manhattan|Brooklyn|Queens|Bronx|Staten Island)\s*\(NYC\)\s*Building Address/);
    const price = dollars(html.match(/detail-right-price[^>]*>\s*(\$[\d,]+)/)?.[1]);
    const from = isoDate(after("Earliest Move-In"));
    if (!place || !price || !from) continue; // not NYC, or not a live listing
    if (price < 500 || price > 20000) continue;

    const type = (after("Listing type:") ?? "").toLowerCase();
    const beds = (after("Bedrooms:") ?? "").toLowerCase();
    const decor = (after("Decor:") ?? "").toLowerCase();
    const latest = after("Latest move-out:");
    const roomType = /shared/.test(type) ? "shared" : /room/.test(type) ? "private room" : /studio/.test(beds) ? "studio" : "entire place";
    out.push({
      id: `leasebreak-${id}`,
      source: "leasebreak",
      url,
      title: `${roomType === "entire place" ? `${beds === "studio" ? "Studio" : `${beds}-bedroom`} place` : type || "Rental"} in ${place[1].trim()}`,
      location: place[1].trim(),
      borough: place[2],
      price,
      bedrooms: /^\d+$/.test(beds) ? Number(beds) : 0,
      roomType,
      furnished: /^furnished/.test(decor) ? true : /^unfurnished/.test(decor) ? false : null,
      availableFrom: from,
      availableTo: isoDate(latest),
      photo: html.match(/<meta property="og:image" content="([^"]+)"/)?.[1] ?? null,
    });
    process.stdout.write(".");
  }
  return out;
}

// ---------- Craigslist (New York, sublets / temporary) ----------
// robots.txt only blocks reply, flag and similar pages for "*", not search or
// posts. The search page lists posts newest first; each post has the details.

async function craigslist() {
  const html = await get("https://newyork.craigslist.org/search/sub");
  const items = [...html.matchAll(/<li class="cl-static-search-result"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => ({
    url: m[1].match(/href="([^"]+)"/)?.[1],
    location: clean(m[1].match(/<div class="location">([\s\S]*?)<\/div>/)?.[1] ?? ""),
  }));

  const out = [];
  for (const { url, location } of items) {
    if (out.length >= MAX_PER_SOURCE) break;
    if (!url) continue;
    await sleep(PAUSE_MS);
    let post;
    try {
      post = await get(url);
    } catch (e) {
      console.warn(`  craigslist: ${e.message}`);
      continue;
    }
    let ld = {};
    try {
      ld = JSON.parse(post.match(/id="ld_posting_data"\s*>([\s\S]*?)<\/script>/)?.[1] ?? "{}");
    } catch {}
    const attrs = [...post.matchAll(/<span class="attr important">([\s\S]*?)<\/span>|<span class="valu">([\s\S]*?)<\/span>/g)].map((m) =>
      clean(m[1] ?? m[2]).toLowerCase(),
    );
    const price = dollars(post.match(/<span class="price">([^<]+)/)?.[1]);
    const title = clean(post.match(/<span id="titletextonly">([\s\S]*?)<\/span>/)?.[1] ?? ld.name ?? "");
    // Craigslist's "available" date if the poster set it, else the dates in the title.
    const fromTitle = titleDates(title);
    const from = isoDate(attrs.find((a) => a.startsWith("available"))) ?? fromTitle.from;
    const to = fromTitle.to && from && fromTitle.to > from ? fromTitle.to : null;
    const photo = post.match(/<meta property="og:image" content="([^"]+)"/)?.[1] ?? null;
    const town = ld.address?.addressLocality ?? "";
    // Under $500 is a nightly or weekly price; skip it, like posts with no title.
    if (!price || price < 500 || price > 20000 || !title) continue;
    // The same post is often listed twice.
    if (out.some((o) => o.title === title.slice(0, 120) && o.price === price)) continue;
    if (isDud({ title, from, to, photo })) continue;

    const beds = Number(ld.numberOfBedrooms) || 0;
    // Read the title first: posters tick Craigslist's "private room" box even
    // for a whole apartment.
    const roomType = /\bshared\b/i.test(title)
      ? "shared"
      : /\b(room|bedroom) (available )?(in|for)\b|\broom\b(?!s)|\bbedroom sublet\b/i.test(title) && !/\b(1|one)[- ]?(br|bed|bedroom)\b(?! (available )?in)|entire|whole/i.test(title)
        ? "private room"
        : /\bstudio\b/i.test(title)
          ? "studio"
          : /\b\d[- ]?(br|bd|bed|bedroom)s?\b|\b(one|two|three)[- ]bedroom\b|\b(apartment|apt|entire|whole)\b/i.test(title)
            ? "entire place"
            : attrs.includes("private room")
              ? "private room"
              : "entire place";
    out.push({
      id: `craigslist-${url.split("/").pop()}`,
      source: "craigslist",
      url,
      title: title.slice(0, 120),
      location: [location, town].filter(Boolean).join(", "),
      borough: town,
      price,
      bedrooms: beds,
      roomType,
      furnished: attrs.includes("furnished") ? true : null,
      availableFrom: from,
      availableTo: to,
      photo,
    });
    process.stdout.write(".");
  }
  // One poster copying a title across neighborhoods ("Williamsburg sublet
  // December 16 - January 18", "Nolita sublet December 16 - ...") is a common
  // scam pattern: drop a template that shows up three or more times.
  const template = (o) => `${o.title.toLowerCase().replace(/^.*?\bsublet\b/, "sublet")}|${o.availableFrom}|${o.availableTo}`;
  const counts = new Map();
  for (const o of out) counts.set(template(o), (counts.get(template(o)) ?? 0) + 1);
  const kept = out.filter((o) => counts.get(template(o)) < 3);
  if (kept.length < out.length) skipped["copied title across neighborhoods"] = out.length - kept.length;
  return kept;
}

// ---------- Run ----------

const SOURCES = { leasebreak, craigslist };
const only = process.argv.slice(2);
const previous = JSON.parse(await readFile(OUT, "utf8").catch(() => '{"sources":{}}'));
const sources = { ...previous.sources };

for (const [name, run] of Object.entries(SOURCES)) {
  if (only.length && !only.includes(name)) continue;
  process.stdout.write(`${name} `);
  try {
    const listings = await run();
    sources[name] = { fetchedAt: new Date().toISOString(), listings };
    console.log(` ${listings.length} listings`);
    if (Object.keys(skipped).length) console.log(`  left out: ${Object.entries(skipped).map(([k, n]) => `${n} ${k}`).join(", ")}`);
    for (const k of Object.keys(skipped)) delete skipped[k];
  } catch (e) {
    // Keep the last good copy of a source that failed this time.
    console.warn(` failed (${e.message}); keeping the previous ${sources[name]?.listings.length ?? 0}`);
  }
}

await writeFile(OUT, JSON.stringify({ sources }, null, 2) + "\n");
console.log(`Wrote ${new URL(OUT).pathname}`);
