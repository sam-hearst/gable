import type { Metadata } from "next";
import { AppShell } from "@/components/app/AppShell";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { FavoritesProvider } from "@/components/search/FavoritesProvider";
import { SavedCount } from "@/components/search/HeartButton";
import { ResultCard } from "@/components/search/ResultCard";
import { ChatThread } from "@/components/search/ChatThread";
import { SearchSession } from "@/components/search/SearchSession";
import { getFavorites } from "@/lib/favorites";
import { search } from "@/lib/search";
import { logSearch } from "@/lib/search-log";
import { getApprovedListings } from "@/lib/student-listings";
import { getExternalListings } from "@/lib/external-listings";
import { SignupGate } from "@/components/search/SignupGate";
import { getCurrentUser } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/supabase/config";
import { SAMPLE_LISTINGS } from "@/content/listings";
import { showSamples } from "@/lib/mode";
import "./search.css";

export const metadata: Metadata = {
  title: "Your search | Gable",
  description: "Places that fit what you asked for, and what we checked about each one.",
};



// The conversation so far: every ?q= in order (the first request, then
// follow-ups), trimmed, at most the last 10.
function readMessages(raw: string | string[] | undefined) {
  const all = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return all
    .map((m) => m.trim().slice(0, 500))
    .filter(Boolean)
    .slice(-10);
}

// Everything that depends on the conversation (?q=). It sits in Suspense so
// the rest of the page is prerendered and this streams in once Claude (or the
// keyword fallback) has read it.
async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const messages = readMessages((await searchParams).q);
  // Calling Claude is per-request work: without this, Next.js also runs it
  // during its prerender check, which errors on the SDK's Date.now() and
  // makes a second, aborted API call.
  await connection();
  // On production (real data only) you need an account to see matches, so
  // signed-out visitors, like people arriving from our ads, get a sign-up card
  // instead of results. Staging stays open for demos and usability tests.
  const user = supabaseConfigured ? await getCurrentUser() : null;
  if (!showSamples && supabaseConfigured && !user) {
    return <SignupGate messages={messages} />;
  }
  // Real student listings (approved only), sublets from other sites, plus the
  // samples on staging.
  const [real, favorites] = await Promise.all([getApprovedListings(), getFavorites()]);
  const external = getExternalListings();
  // Count this as a search by the signed-in user (our core action); runs alongside the search.
  const logged = logSearch(messages);
  const { reply, results, matched } = await search(messages, [...real, ...external, ...(showSamples ? SAMPLE_LISTINGS : [])]);
  await logged;

  return (
    <FavoritesProvider initialIds={favorites.ids} signedIn={Boolean(favorites.user)}>
      <SearchSession messages={messages}>
        {/* Chat on the left (what you asked, Gable's answer, refine box); places on the right. */}
        {/* The chat lives in its own panel: header, messages, refine box at the bottom. */}
        <aside className="search-side chat-panel" aria-label="Your search">
          <div className="chat-panel-head">
            <span>Your search</span>
            <Link className="chat-panel-new" href="/explore">
              New search
            </Link>
          </div>
          <ChatThread reply={reply} />
        </aside>

        <div className="search-results">
          <div className="search-results-top">
            {!matched && <h2 className="closest-head">Closest options</h2>}
            <SavedCount />
          </div>
          {results.length ? (
            <div className="results">
              {results.map((r) => (
                <ResultCard key={r.listing.id} l={r.listing} misses={r.misses} />
              ))}
            </div>
          ) : (
            <div className="results-empty">
              <h2>No sublets here yet</h2>
              <p>Nothing matches yet. Try a wider area or different dates.{user ? " You're signed in, so we'll email you when new rooms go live." : ""}</p>
              <Link className="btn btn-sm" href="/sublet-your-room">
                List your room
              </Link>
            </div>
          )}
          <p className="search-fine search-fine-under">
            {showSamples
              ? "Places marked Real listing were posted by students and checked by our team. Places marked with another site's name come from that site, and we haven't checked them. The rest are samples for our demo. "
              : "Places marked Real listing were posted by students and checked by our team. Places marked with another site's name come from that site, and we haven't checked them. "}
            <Link href="/sublet-your-room">List your room</Link>
          </p>
        </div>
      </SearchSession>
    </FavoritesProvider>
  );
}

function Loading() {
  return (
    <div className="search-layout">
      <div className="search-side">
        <div className="search-thread">
          <div className="search-msg search-msg-gable" role="status" aria-busy="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="search-msg-icon" src="/logo/gable-favicon.svg" alt="Gable" width={28} height={28} />
            <p>Reading your request…</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Search({ searchParams }: PageProps<"/search">) {
  return (
    <AppShell current="explore">
      <main>
        <section className="search-main">
          <div className="search-wrap">
            <Suspense fallback={<Loading />}>
              <Results searchParams={searchParams} />
            </Suspense>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
