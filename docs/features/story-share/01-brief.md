# Brief: Share a listing to your Instagram story

## Context

Students already advertise sublets on their Instagram stories, with a
screenshot and "DM me". Strava turns each run into a story card people want to
post, and every post brings Strava new users. A Gable listing could do the
same: the lister gets more eyes on their room, and every story is a Gable ad
seen by their friends, who are the students we want.

**Who:** a student who posted their room on Gable (the Jordan persona), and
renters who want to send a place to a friend they'd live with.

## Solution outline

1. On a real, approved listing (`/sublet/[id]`), a **Share to your Instagram
   story** button.
2. It makes a 1080x1920 story image at `/sublet/[id]/story` (Next's built-in
   `ImageResponse`): one clean white card over a blurred copy of the
   listing's first photo (a see-through background came out black when posted
   from an iPhone), with room above it for the link sticker. On the card: the sharer's
   photo half over the top edge, a headline ("Check out my place" for the
   lister, decided by the session, not the form, or "Found this sublet on
   Gable" for anyone else), "Private listing" and "Your trusted network" labels,
   price, area and dates, a strip of up to five photos that runs off the
   card's edge like a carousel, room facts, and Gable's mark with
   "<Name>'s place on Gable" and gable.fit. The poster puts the link
   sticker above the card; the image itself can't be tapped. Brand colors and Plus
   Jakarta Sans (`assets/fonts/`, open font license).
   Listing photos go through `sharp` first, because `ImageResponse` can't draw
   WebP and ignores a phone photo's rotation. A photo that won't load is left
   out; with none, the background is plain sage.
   The sharer's photo is optional: picked right before sharing, shrunk in the browser
   to a 360px JPEG (which also turns an iPhone's HEIC into something we can
   draw), sent with POST, drawn into the image and never stored. Without one,
   the lister gets their initial in a green circle.
   The image is made as soon as the page loads (and again when the photo
   changes), so the tap can open the share sheet straight away: phones only
   allow that right after a tap.
3. On a phone, the button copies the listing's link, then opens the share
   sheet with the image; the person picks Instagram, then Story. On a laptop,
   the image downloads.
4. Instagram lets only native apps attach a link to a story, so the page says,
   before the tap, to add the link with Instagram's Link sticker and shows it with a
   Copy button.
5. GA4 event `story_share` (method: `share_sheet` or `download`, owner:
   true/false).

## Not now

- Attaching the link automatically (needs a native app and a Meta app ID).
- Story images for sublets from other sites: they aren't ours to promote.
- A short link (`gable.fit/s/abc`) to read off the image.
