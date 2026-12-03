import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { money, shortDate } from "@/lib/format";
import { getStudentListing } from "@/lib/student-listings";

// A 1080x1920 Instagram story image of one real listing, like Strava's
// activity cards: the photo, price, area and dates, with Gable's mark. The
// "Share to your story" button on /sublet/[id] hands it to Instagram through
// the phone's share sheet. Instagram doesn't let a website attach a link, so
// the image ends with where to find the place; the poster adds the link
// sticker themselves.
//
// Row level security decides what this can draw, like the listing page:
// approved listings for anyone, plus your own pending ones.

const W = 1080;
const H = 1920;
// Instagram covers about the top and bottom 250px with its own buttons.
const SAFE = 250;

const INK = "#1E2B24";
const INK_FAINT = "#5A6A60";
const BG = "#FFFCF6";
const ACCENT = "#2B7A4B";
const SAGE = "#EAF2E6";
const WARM = "#FBE9D5";
const SUN = "#F2A65A";

const ROOM_LABEL = { "private room": "Private room", studio: "Studio", shared: "Shared room" };

const fonts = Promise.all([
  readFile(join(process.cwd(), "assets/fonts/PlusJakartaSans-Medium.ttf")),
  readFile(join(process.cwd(), "assets/fonts/PlusJakartaSans-Bold.ttf")),
]);

// The Gable mark (public/logo/gable-mark.svg), inlined so it needs no fetch.
const MARK = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="1" y="1" width="98" height="98" rx="25" fill="#FFFCF6" stroke="#CFE0C8" stroke-width="2"/><path d="M16 46 L50 20 L84 46 M26 52 V82 H74 V52" fill="none" stroke="#2B7A4B" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="50" cy="64" r="6.5" fill="#F2A65A"/><path d="M47 66 H53 L55 77 H45 Z" fill="#F2A65A"/></svg>',
)}`;

type Listing = NonNullable<Awaited<ReturnType<typeof getStudentListing>>>["listing"];

// GET draws the story without a face. POST takes the sharer's photo (a small
// JPEG the browser made from their pick, field "face") and puts it next to the
// headline. The photo is only drawn into this image; it's never stored.
export async function GET(_request: Request, { params }: RouteContext<"/sublet/[id]/story">) {
  const found = await getStudentListing((await params).id);
  if (!found) return new Response("Not found", { status: 404 });
  return story(found.listing, { mine: found.isOwner, face: null });
}

const MAX_FACE_BYTES = 1_500_000;

export async function POST(request: Request, { params }: RouteContext<"/sublet/[id]/story">) {
  const found = await getStudentListing((await params).id);
  if (!found) return new Response("Not found", { status: 404 });
  let face: string | null = null;
  const file = (await request.formData().catch(() => null))?.get("face");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FACE_BYTES || !["image/jpeg", "image/png"].includes(file.type)) {
      return new Response("That photo didn't work. Try a different one.", { status: 400 });
    }
    face = `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`;
  }
  // Who's sharing comes from the session, not the form: "Check out my place"
  // only for the lister.
  return story(found.listing, { mine: found.isOwner, face });
}

async function story(l: Listing, { mine, face }: { mine: boolean; face: string | null }) {
  const [medium, bold] = await fonts;
  const headline = mine ? "Check out my place" : "Found this sublet on Gable";
  const facts = [ROOM_LABEL[l.roomType], l.furnished ? "Furnished" : "Unfurnished", `Sleeps ${l.sleeps}`].join(" · ");

  return new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          display: "flex",
          flexDirection: "column",
          background: BG,
          padding: `${SAFE - 40}px 80px ${SAFE}px`,
          fontFamily: "Plus Jakarta Sans",
          color: INK,
        }}
      >
        {/* The sharer's face (or the lister's initial) and the headline, with Gable's mark */}
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          {face ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={face}
              alt=""
              width={150}
              height={150}
              style={{ borderRadius: 999, objectFit: "cover", border: `6px solid ${ACCENT}` }}
            />
          ) : mine ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 150,
                height: 150,
                borderRadius: 999,
                background: ACCENT,
                color: BG,
                fontSize: 72,
                fontWeight: 700,
              }}
            >
              {l.lister.firstName.slice(0, 1).toUpperCase()}
            </div>
          ) : null}
          {/* Kept clear of the right edge, where Instagram puts its own buttons */}
          <div style={{ display: "flex", flex: 1, paddingRight: 90, fontSize: 66, fontWeight: 700, letterSpacing: "-0.035em", lineHeight: 1.1 }}>
            {headline}
          </div>
        </div>

        {/* The listing's first photo */}
        <div
          style={{
            display: "flex",
            marginTop: 48,
            width: W - 160,
            height: 600,
            borderRadius: 48,
            overflow: "hidden",
            background: SAGE,
            position: "relative",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={l.photos[0].src} alt="" width={W - 160} height={600} style={{ objectFit: "cover" }} />
          {l.status === "approved" && (
            <div
              style={{
                position: "absolute",
                top: 32,
                left: 32,
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "14px 26px",
                borderRadius: 999,
                background: WARM,
                fontSize: 32,
                fontWeight: 700,
              }}
            >
              <div style={{ width: 16, height: 16, borderRadius: 999, background: SUN }} />
              Checked by the Gable team
            </div>
          )}
        </div>

        {/* What and where */}
        <div style={{ display: "flex", marginTop: 52, fontSize: 38, fontWeight: 500, color: INK_FAINT }}>
          {`Sublet · ${l.neighborhood}`}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", marginTop: 6 }}>
          <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: "-0.035em" }}>{money(l.price)}</div>
          <div style={{ fontSize: 44, fontWeight: 500, color: INK_FAINT, marginLeft: 14, marginBottom: 22 }}>/month</div>
        </div>
        <div style={{ display: "flex", marginTop: 10, fontSize: 44, fontWeight: 700 }}>
          {`${shortDate(l.availableFrom)} – ${shortDate(l.availableTo)}`}
        </div>
        <div style={{ display: "flex", marginTop: 10, fontSize: 38, fontWeight: 500, color: INK_FAINT }}>{facts}</div>

        {/* The empty space above the bar is where the poster drops Instagram's
            link sticker; the bar points up at it. */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 28,
            marginTop: "auto",
            flexShrink: 0,
            padding: "30px 40px",
            borderRadius: 32,
            background: ACCENT,
            color: BG,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={MARK} width={88} height={88} alt="" />
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>{`${l.lister.firstName}'s place on Gable`}</div>
            <div style={{ fontSize: 30, fontWeight: 500, marginTop: 6, opacity: 0.9 }}>Tap the link above to see it</div>
          </div>
          {/* An arrow pointing up at the link sticker, drawn with borders since the font has no arrow glyph */}
          <div style={{ display: "flex", width: 40, height: 40, marginTop: 14, borderTop: `8px solid ${BG}`, borderRight: `8px solid ${BG}`, transform: "rotate(-45deg)" }} />
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: [
        { name: "Plus Jakarta Sans", data: medium, weight: 500, style: "normal" },
        { name: "Plus Jakarta Sans", data: bold, weight: 700, style: "normal" },
      ],
      // Per visitor (row level security), and a listing can change or be taken down.
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
