import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { money, shortDate } from "@/lib/format";
import { getStudentListing } from "@/lib/student-listings";

// An Instagram story of one real listing, like Strava's activity cards: a
// clean white card with the price, area, dates and photos, with Gable's mark,
// over a blurred copy of the listing's first photo. The background is drawn in
// because a see-through one came out black when posted from an iPhone. The
// space above the card is for the link sticker. The "Share to your story"
// button on /sublet/[id] hands it to Instagram through the phone's share sheet. Instagram doesn't let a website attach a link, so the
// poster adds the link sticker themselves, above the card.
//
// Row level security decides what this can draw, like the listing page:
// approved listings for anyone, plus your own pending ones.

// Instagram's story size.
const W = 1080;
const H = 1920;
// Space beside the card, and below it, clear of Instagram's own buttons.
const PAD = 40;
const BOTTOM = 360;

const INK = "#1E2B24";
const INK_FAINT = "#5A6A60";
const WHITE = "#FFFFFF";
const ACCENT = "#2B7A4B";
const SAGE = "#EAF2E6";
const LINE = "#E6ECE4";

const ROOM_LABEL = { "private room": "Private room", studio: "Studio", shared: "Shared room", "entire place": "Entire place" };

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
// JPEG the browser made from their pick, field "face") and puts it on the
// card. The photo is only drawn into this image; it's never stored.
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

const AVATAR = 132;
const MAX_STRIP = 5;

const dataUrl = (jpeg: Buffer) => `data:image/jpeg;base64,${jpeg.toString("base64")}`;

// The listing's photos, ready to draw. ImageResponse can't draw WebP and
// ignores a phone photo's rotation, so each one is turned upright and made
// into a small JPEG here. A photo that won't load is left out.
async function readyPhotos(photos: Listing["photos"]) {
  const loaded = await Promise.all(
    photos.slice(0, MAX_STRIP).map(async ({ src }) => {
      try {
        const res = await fetch(src, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const original = Buffer.from(await res.arrayBuffer());
        const tile = await sharp(original).autoOrient().resize(500, 380).flatten({ background: WHITE }).jpeg({ quality: 82 }).toBuffer();
        return { original, tile: dataUrl(tile) };
      } catch (e) {
        console.warn("[story] left out a photo:", e instanceof Error ? e.message : e);
        return null;
      }
    }),
  );
  const ok = loaded.filter((p) => p !== null);
  const background = ok[0]
    ? dataUrl(
        await sharp(ok[0].original)
          .autoOrient()
          .resize(W / 2, H / 2)
          .flatten({ background: SAGE })
          .blur(30)
          .modulate({ brightness: 0.8 })
          .jpeg({ quality: 85 })
          .toBuffer(),
      )
    : null;
  return { tiles: ok.map((p) => p.tile), background };
}

async function story(l: Listing, { mine, face }: { mine: boolean; face: string | null }) {
  const [[medium, bold], { tiles, background }] = await Promise.all([fonts, readyPhotos(l.photos)]);
  const headline = mine ? "Check out my place" : "Found this sublet on Gable";
  const facts = [ROOM_LABEL[l.roomType], l.furnished ? "Furnished" : "Unfurnished", `Sleeps ${l.sleeps}`].join(" · ");
  const hasAvatar = Boolean(face) || mine;

  return new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          display: "flex",
          position: "relative",
          fontFamily: "Plus Jakarta Sans",
          color: INK,
          background: SAGE,
        }}
      >
        {background && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={background} alt="" width={W} height={H} style={{ position: "absolute", top: 0, left: 0 }} />
        )}

        {/* The card. The poster drops Instagram's link sticker above it. */}
        <div
          style={{
            position: "absolute",
            left: PAD,
            bottom: BOTTOM,
            width: W - PAD * 2,
            display: "flex",
            flexDirection: "column",
            padding: `${hasAvatar ? AVATAR / 2 + 28 : 56}px 56px 44px`,
            borderRadius: 44,
            background: WHITE,
            boxShadow: "0 16px 40px rgba(0,0,0,0.18)",
          }}
        >
          {/* The sharer's face (or the lister's initial), half over the card's top edge */}
          {face ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={face}
              alt=""
              width={AVATAR}
              height={AVATAR}
              style={{
                position: "absolute",
                top: -AVATAR / 2,
                left: 56,
                borderRadius: 999,
                objectFit: "cover",
                border: `6px solid ${WHITE}`,
              }}
            />
          ) : mine ? (
            <div
              style={{
                position: "absolute",
                top: -AVATAR / 2,
                left: 56,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: AVATAR,
                height: AVATAR,
                borderRadius: 999,
                border: `6px solid ${WHITE}`,
                background: ACCENT,
                color: WHITE,
                fontSize: 60,
                fontWeight: 700,
              }}
            >
              {l.lister.firstName.slice(0, 1).toUpperCase()}
            </div>
          ) : null}

          <div style={{ display: "flex", fontSize: 50, fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1.1 }}>
            {headline}
          </div>

          {/* Posted by a student, not a broker */}
          <div style={{ display: "flex", gap: 12, marginTop: 24 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 20px",
                borderRadius: 999,
                background: SAGE,
                color: ACCENT,
                fontSize: 26,
                fontWeight: 700,
              }}
            >
              <div style={{ width: 12, height: 12, borderRadius: 999, background: ACCENT }} />
              Private listing
            </div>
            {l.status === "approved" && (
              <div
                style={{
                  display: "flex",
                  padding: "8px 20px",
                  borderRadius: 999,
                  border: `2px solid ${LINE}`,
                  color: INK_FAINT,
                  fontSize: 26,
                  fontWeight: 700,
                }}
              >
                Your trusted network
              </div>
            )}
          </div>

          {/* What, where, when */}
          <div style={{ display: "flex", alignItems: "flex-end", marginTop: 44 }}>
            <div style={{ fontSize: 84, fontWeight: 700, letterSpacing: "-0.035em", lineHeight: 1 }}>{money(l.price)}</div>
            <div style={{ fontSize: 32, fontWeight: 500, color: INK_FAINT, marginLeft: 10, marginBottom: 8 }}>/month</div>
          </div>
          <div style={{ display: "flex", marginTop: 22, fontSize: 34, fontWeight: 700 }}>
            {`${l.neighborhood} · ${shortDate(l.availableFrom)} – ${shortDate(l.availableTo)}`}
          </div>
          {/* The other photos in a strip that runs off the card's right edge,
              so it reads like a carousel you could swipe */}
          {tiles.length > 0 && (
            <div style={{ display: "flex", gap: 14, marginTop: 20, marginRight: -56, overflow: "hidden" }}>
              {tiles.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={i}
                  src={src}
                  alt=""
                  width={250}
                  height={190}
                  style={{ flexShrink: 0, borderRadius: 22, objectFit: "cover", background: SAGE }}
                />
              ))}
            </div>
          )}
          <div style={{ display: "flex", marginTop: tiles.length > 0 ? 18 : 8, fontSize: 30, fontWeight: 500, color: INK_FAINT }}>{facts}</div>

          {/* Gable's mark and address */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 18,
              marginTop: 44,
              paddingTop: 30,
              borderTop: `2px solid ${LINE}`,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={MARK} width={56} height={56} alt="" />
            <div style={{ display: "flex", flex: 1, fontSize: 30, fontWeight: 700 }}>{`${l.lister.firstName}'s place on Gable`}</div>
            <div style={{ display: "flex", fontSize: 26, fontWeight: 500, color: INK_FAINT }}>gable.fit</div>
          </div>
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
