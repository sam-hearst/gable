# System overview

First sketch, made before any code exists. Update it as decisions are made.

```mermaid
flowchart LR
    user["User<br/>(browser or phone)"] --> web["Next.js app<br/>landing page + app"]
    web --> api["API routes<br/>(Next.js server)"]
    api --> db[("Our database<br/>listings, users, saved searches")]
    user -- "listing photos<br/>(own folder only)" --> photos[("Supabase Storage<br/>listing-photos")]
    lister["Student lister"] -- "/sublet-your-room" --> web
    team["Gable team"] -- "approves by hand<br/>(Supabase dashboard)" --> db
    importer["npm run import-listings<br/>(scripts/import-listings.mjs)"] -- "Craigslist, Leasebreak<br/>sublets" --> json[("src/content/<br/>external-listings.json")]
    json --> web
    user -- "View on Craigslist" --> other["The original post<br/>on the other site"]
    api -. "STILL OPEN" .-> apis["Real estate / MLS APIs"]
```

## What's decided
- One Next.js app serves both the landing pages and the product.
- Waitlist signups (email, what they're looking for, page, UTMs) go to a
  Supabase `signups` table through a server action (`src/app/actions.ts`).
- Search (demo): the homepage chat box sends people to `/search?q=...`. It
  searches the hand-written sample listings in `src/content/listings.ts` plus
  approved real listings.
- Real listings (option B, decided Nov 5, 2026): students post sublets on
  `/sublet-your-room` (demo site). They go to a Supabase `student_listings`
  table as `pending`, with photos in the `listing-photos` Storage bucket. The
  team checks each one by hand and approves it in the dashboard; only then does
  it show in search, labeled "Real listing", at `/sublet/[id]`.
- Private messages: a renter and a lister message each other in the app (Supabase
  `listing_dms`, row level security); the lister's email is never shown to renters.
- Accounts: Supabase Auth (email + password). Each user's hearted listings
  are rows in a Supabase `favorites` table, shown on `/favorites` with a map.

- Sublets from other sites (option A, approved Nov 30, 2026): a script reads
  current NYC sublets from sublet sites whose robots.txt allows it (Craigslist;
  Leasebreak blocks our crawler for now) into `src/content/external-listings.json`,
  committed to the repo. Search shows them next to student listings with the
  site's logo and "From <site>"; the button opens the original post. Gable
  hasn't checked them, and the page says so.

## What's still open
- **More listing sources.** MLS access is still blocked. A few real estate
  APIs were found and still need assessing. Refreshing imported sublets is a
  manual run for now; it could become a scheduled job.
- Hosting (Railway or Vercel). Supabase is the database for signups,
  favorites and student listings.
