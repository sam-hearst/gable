import Link from "next/link";
import { Photo } from "@/components/landing/Photo";
import type { SampleListing } from "@/content/listings";
import { money, shortDate } from "@/lib/format";
import {
  SOURCE_LOGO,
  SOURCE_NAME,
  isExternalListing,
  isStudentListing,
  type AnyListing,
  type ExternalListing,
} from "@/lib/student-listing-fields";
import { HeartButton } from "./HeartButton";

const ROOM_LABEL = { "private room": "Private room", studio: "Studio", shared: "Shared room", "entire place": "Entire place" };

// The one "what we checked" item shown on the photo: the strongest check the
// listing has.
function photoBadge(l: SampleListing) {
  return l.checked.find((c) => c === "Lease on file") ?? l.checked.find((c) => c === "Photos checked") ?? l.checked[0];
}

// The short green line: how fast the lister replies, and the travel time from
// the listing's subway line ("Replies in ~3h · 20 min to Times Sq").
function quickFacts(l: SampleListing) {
  const reply = l.replySpeed.replace(/^Usually replies/, "Replies").replace(/ in (\d+)h$/, " in ~$1h");
  const travel = l.subway.split(", ").pop();
  return [reply, travel && /min|walk/.test(travel) ? travel : null].filter(Boolean).join(" · ");
}

// A search result: photo with one check and the heart, then price, what and
// where, dates, and a short line of facts. For a closest option (no full
// match), `misses` says honestly what's different. A real student listing is
// badged "Real listing", opens its own page (/sublet/[id]) and can be hearted
// like the samples.
export function ResultCard({ l, misses = [] }: { l: AnyListing; misses?: string[] }) {
  if (isExternalListing(l)) return <ExternalCard l={l} misses={misses} />;
  const real = isStudentListing(l);
  return (
    <article className="result">
      <div className="photo">
        {real ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={l.photos[0].src} alt={l.photos[0].alt} loading="lazy" />
        ) : (
          <Photo id={l.photo.id} width={600} alt={l.photo.alt} />
        )}
        <span className={real ? "badge badge-real" : "badge"}>
          <span className="dot" />
          {real ? "Real listing" : photoBadge(l)}
        </span>
        <HeartButton id={l.id} title={l.title} />
      </div>
      <div className="body">
        <div className="price">
          {money(l.price)}
          <span>/month</span>
        </div>
        <h2 className="kind">
          {ROOM_LABEL[l.roomType]} · {l.neighborhood}
        </h2>
        <div className="when">
          Sublet · {shortDate(l.availableFrom)} – {shortDate(l.availableTo)} · {l.furnished ? "furnished" : "unfurnished"}
        </div>
        <div className="fit">{real ? `Posted by ${l.lister.firstName}, ${l.lister.school}` : quickFacts(l)}</div>
        {misses.length > 0 && <div className="misses">Not quite: {misses.join(" · ")}</div>}
        <Link
          className="btn btn-sm"
          href={real ? `/sublet/${l.id}` : `/listing/${l.id}`}
          style={{ marginTop: 12, alignSelf: "flex-start" }}
        >
          {real ? "View and contact" : "View"}
        </Link>
      </div>
    </article>
  );
}

// A sublet from another site: that site's logo and name on the photo, and the
// button opens the original post in a new tab. No heart and no "checked"
// badge: we haven't checked it, and favorites only hold places on Gable.
function ExternalCard({ l, misses }: { l: ExternalListing; misses: string[] }) {
  const site = SOURCE_NAME[l.source];
  const dates = !l.datesKnown
    ? "dates in the post"
    : l.openEnded
      ? `from ${shortDate(l.availableFrom)}, end date open`
      : `${shortDate(l.availableFrom)} – ${shortDate(l.availableTo)}`;
  return (
    <article className="result result-external">
      <div className="photo">
        {l.photo ? (
          // The source's own photo, shown from their site.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={l.photo} alt={`Photo from the ${site} post: ${l.title}`} loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <div className="photo-none">No photo on the {site} post</div>
        )}
        <span className="badge badge-source">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SOURCE_LOGO[l.source]} alt="" width={16} height={16} />
          From {site}
        </span>
      </div>
      <div className="body">
        <div className="price">
          {money(l.price)}
          <span>/month</span>
        </div>
        <h2 className="kind">
          {ROOM_LABEL[l.roomType]} · {l.neighborhood}
        </h2>
        <div className="when">
          Sublet · {dates}
          {l.furnishedKnown ? ` · ${l.furnished ? "furnished" : "unfurnished"}` : ""}
        </div>
        <div className="fit">{l.title}</div>
        {misses.length > 0 && <div className="misses">Not quite: {misses.join(" · ")}</div>}
        <a
          className="btn btn-sm"
          href={l.sourceUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          style={{ marginTop: 12, alignSelf: "flex-start" }}
        >
          View on {site}
        </a>
      </div>
    </article>
  );
}
