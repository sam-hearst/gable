import "server-only";
import data from "@/content/external-listings.json";
import type { RoomType } from "@/content/listings";
import { BOROUGHS, NEIGHBORHOODS, SOURCE_NAME, nycToday, type ExternalListing, type ExternalSource } from "./student-listing-fields";

// Sublets from other sites, pulled into src/content/external-listings.json by
// `npm run import-listings` (scripts/import-listings.mjs). Each one gets a
// neighborhood from our list (so search can filter it like any other
// listing) and is dropped if it isn't in the five boroughs or has ended.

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
  availableFrom: string | null; // null when the post gives dates only in its text
  availableTo: string | null;
  photo: string | null;
};

const stripBorough = (n: string) => n.replace(/, (Brooklyn|Queens|Bronx|Staten Island)$/, "");
const loose = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Our neighborhood names, longest first so "east williamsburg" wins over
// "williamsburg" and "east harlem" over "harlem". Boroughs are left out
// here; they're the fallback below.
const NAMES = NEIGHBORHOODS.filter((n) => !BOROUGHS.includes(n))
  .map((n) => [loose(stripBorough(n)), n] as const)
  .sort(([a], [b]) => b.length - a.length);

// How other sites spell places we name differently.
const ALIASES: [RegExp, string][] = [
  [/\bbed ?stuy\b/, "Bedford-Stuyvesant, Brooklyn"],
  [/\bstuy ?town\b/, "Stuyvesant Town"],
  [/\blit(tle)? italy\b/, "Little Italy"],
  [/\buws\b/, "Upper West Side"],
  [/\bues\b/, "Upper East Side"],
  [/\bfidi\b/, "Financial District"],
  [/\blic\b/, "Long Island City, Queens"],
  [/\bhells? kitchen\b/, "Hell's Kitchen"],
  [/\bmidtown west\b/, "Hell's Kitchen"],
  [/\bdumbo\b/, "DUMBO"],
];

// Places that are in a borough without being one of our neighborhoods.
const BOROUGH_TOWNS: [RegExp, string][] = [
  [/\b(manhattan|new york)\b/, "Manhattan"],
  [/\b(brooklyn|bk)\b/, "Brooklyn"],
  [/\b(queens|jamaica|flushing|bayside|corona|ozone park|richmond hill|woodhaven|maspeth|middle village|glendale|fresh meadows|whitestone)\b/, "Queens"],
  [/\bbronx\b/, "Bronx"],
  [/\bstaten island\b/, "Staten Island"],
];

export function toNeighborhood(location: string, borough: string): string | null {
  const text = ` ${loose(location)} `;
  for (const [re, name] of ALIASES) if (re.test(text)) return name;
  for (const [name, full] of NAMES) if (text.includes(` ${name} `)) return full;
  const where = ` ${loose(`${location} ${borough}`)} `;
  for (const [re, name] of BOROUGH_TOWNS) if (re.test(where)) return name;
  return null;
}

const ROOM_TYPES: RoomType[] = ["private room", "studio", "shared", "entire place"];
const plusYear = (iso: string) => `${Number(iso.slice(0, 4)) + 1}${iso.slice(4)}`;

function toListing(r: Raw, fetchedOn: string): ExternalListing | null {
  const neighborhood = toNeighborhood(r.location, r.borough);
  if (!neighborhood || !(r.source in SOURCE_NAME) || !ROOM_TYPES.includes(r.roomType as RoomType)) return null;
  const roomType = r.roomType as RoomType;
  return {
    kind: "external",
    id: r.id,
    source: r.source as ExternalSource,
    sourceUrl: r.url,
    title: r.title,
    neighborhood,
    roomType,
    sleeps: roomType === "entire place" ? Math.max(1, r.bedrooms) : 1,
    price: r.price,
    // No dates on the post: treat it as free from the day we fetched it, so
    // search can still place it, and say "dates in the post" on the card.
    availableFrom: r.availableFrom ?? fetchedOn,
    availableTo: r.availableTo ?? plusYear(r.availableFrom ?? fetchedOn),
    openEnded: !r.availableTo,
    datesKnown: Boolean(r.availableFrom),
    // Search needs a yes or no; the card doesn't claim either when the post didn't say.
    furnished: r.furnished ?? true,
    furnishedKnown: r.furnished !== null,
    photo: r.photo,
  };
}

// Every imported sublet that's still available, newest import first.
export function getExternalListings(): ExternalListing[] {
  const today = nycToday();
  const sources = Object.values((data as { sources: Record<string, { fetchedAt: string; listings: Raw[] }> }).sources);
  return sources
    .flatMap((s) => s.listings.map((r) => toListing(r, s.fetchedAt.slice(0, 10))))
    .filter((l): l is ExternalListing => l !== null && l.availableTo >= today);
}
