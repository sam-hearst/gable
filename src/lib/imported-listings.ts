import "server-only";
import data from "@/content/external-listings.json";
import type { RoomType } from "@/content/listings";
import type { ExternalListing } from "./external-listing-fields";
import { nycToday } from "./student-listing-fields";

// Sublets imported from other sublet sites by `npm run import-listings`
// (scripts/import-listings.mjs), shown as link cards in the "Elsewhere on the
// web" row next to the ones students share. Dropped if they aren't in the five
// boroughs or have ended.

const SOURCES: Record<string, { name: string; logo: string }> = {
  craigslist: { name: "Craigslist", logo: "/sources/craigslist.ico" },
  leasebreak: { name: "Leasebreak", logo: "/sources/leasebreak.png" },
};

type Raw = {
  id: string;
  source: string;
  url: string;
  title: string;
  location: string;
  borough: string;
  price: number;
  bedrooms: number;
  roomType: string;
  furnished: boolean | null;
  availableFrom: string | null;
  availableTo: string | null;
  photo: string | null;
};

const OUTER = ["Brooklyn", "Queens", "Bronx", "Staten Island"];
// Where a post's town says which borough it's in.
const BOROUGH_OF: [RegExp, string][] = [
  [/\b(manhattan|new york)\b/i, "Manhattan"],
  [/\b(brooklyn|bk)\b/i, "Brooklyn"],
  [/\b(queens|jamaica|flushing|astoria|long island city|sunnyside|woodside|elmhurst|jackson heights|ridgewood|forest hills|bayside|corona)\b/i, "Queens"],
  [/\bbronx\b/i, "Bronx"],
  [/\bstaten island\b/i, "Staten Island"],
];
const ALIASES: [RegExp, string][] = [
  [/\bbed ?stuy\b/i, "Bedford-Stuyvesant"],
  [/\bstuy ?town\b/i, "Stuyvesant Town"],
  [/\blit(tle)? italy\b/i, "Little Italy"],
  [/\buws\b/i, "Upper West Side"],
  [/\bues\b/i, "Upper East Side"],
];

const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

// "Bedstuy, Brooklyn" -> "Bedford-Stuyvesant, Brooklyn"; "East Village, New
// York" -> "East Village"; a town outside the five boroughs -> null.
export function toNeighborhood(location: string, town: string): string | null {
  const where = `${location} ${town}`;
  const borough = BOROUGH_OF.find(([re]) => re.test(where))?.[1];
  if (!borough) return null;
  const first = location.split(/[,/]/)[0].trim();
  const alias = ALIASES.find(([re]) => re.test(location))?.[1];
  const hood = alias ?? (first && !BOROUGH_OF.some(([re]) => re.test(first)) ? titleCase(first.toLowerCase()) : "");
  if (!hood) return borough;
  return OUTER.includes(borough) ? `${hood}, ${borough}` : hood;
}

const ROOM_TYPES: RoomType[] = ["private room", "studio", "shared", "entire place"];
const plusYear = (iso: string) => `${Number(iso.slice(0, 4)) + 1}${iso.slice(4)}`;

export function getImportedListings(): ExternalListing[] {
  const today = nycToday();
  const out: ExternalListing[] = [];
  for (const { fetchedAt, listings } of Object.values(
    (data as { sources: Record<string, { fetchedAt: string; listings: Raw[] }> }).sources,
  )) {
    const fetchedOn = fetchedAt.slice(0, 10);
    for (const r of listings) {
      const source = SOURCES[r.source];
      const neighborhood = toNeighborhood(r.location, r.borough);
      if (!source || !neighborhood || !ROOM_TYPES.includes(r.roomType as RoomType)) continue;
      const from = r.availableFrom ?? fetchedOn;
      const to = r.availableTo ?? plusYear(from);
      if (to < today) continue;
      out.push({
        kind: "external",
        id: r.id,
        url: r.url,
        source: source.name,
        logo: source.logo,
        imported: true,
        title: r.title,
        description: "",
        imageUrl: r.photo,
        neighborhood,
        roomType: r.roomType as RoomType,
        sleeps: r.roomType === "entire place" ? Math.max(1, r.bedrooms) : 1,
        price: r.price,
        availableFrom: from,
        availableTo: to,
        datesKnown: Boolean(r.availableFrom),
        openEnded: !r.availableTo,
        furnished: r.furnished ?? true,
        furnishedKnown: r.furnished !== null,
        addedOn: fetchedOn,
      });
    }
  }
  return out;
}
