import { money, shortDate } from "@/lib/format";
import type { ExternalListing } from "@/lib/external-listing-fields";

const ROOM_LABEL = { "private room": "Private room", studio: "Studio", shared: "Shared room", "entire place": "Entire place" };

// A link card: a sublet someone found on another site. Same layout as a
// Gable result so it's easy to compare, but it says plainly where it's from
// and that we didn't check it, and its button opens the original listing on
// that site in a new tab. The photo is the page's own preview image, loaded
// from its site (never copied to ours).
export function ExternalCard({ l }: { l: ExternalListing }) {
  const dates =
    l.datesKnown === false
      ? "dates in the post"
      : l.openEnded
        ? `from ${shortDate(l.availableFrom)}, end date open`
        : `${shortDate(l.availableFrom)} – ${shortDate(l.availableTo)}`;
  const furnished = l.furnishedKnown === false ? "" : ` · ${l.furnished ? "furnished" : "unfurnished"}`;
  return (
    <article className="result result-external">
      <div className="photo">
        {l.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={l.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <div className="photo-none" aria-hidden="true">
            {l.source}
          </div>
        )}
        <span className="badge badge-external">
          {l.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="badge-logo" src={l.logo} alt="" width={16} height={16} />
          ) : (
            <span className="dot" />
          )}
          On {l.source}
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
          {furnished}
        </div>
        <div className="external-title">{l.title}</div>
        <div className="external-note">
          {l.sample ? "Sample card for the demo" : l.imported ? `Found on ${l.source} ${shortDate(l.addedOn)}` : `Shared ${shortDate(l.addedOn)}`} · not
          checked by Gable
        </div>
        <a
          className="btn btn-sm btn-secondary"
          href={l.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          style={{ marginTop: 12, alignSelf: "flex-start" }}
        >
          View on {l.source} ↗
        </a>
      </div>
    </article>
  );
}
