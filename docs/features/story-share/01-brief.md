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
   `ImageResponse`, no new library). Top: the sharer's photo and a headline,
   "Check out my place" for the lister (decided by the session, not the form)
   or "Found this sublet on Gable" for anyone else. Then the first photo,
   price, area, dates, room facts and "Checked by the Gable team", an empty
   space for Instagram's link sticker, and a green bar with Gable's mark,
   "<Name>'s place on Gable" and an arrow pointing up at the sticker. Brand
   colors and Plus Jakarta Sans (`assets/fonts/`, open font license). It keeps
   clear of the top and bottom 250px, and the top-right corner, which
   Instagram covers with its buttons.
   The photo is optional: picked right before sharing, shrunk in the browser
   to a 360px JPEG (which also turns an iPhone's HEIC into something we can
   draw), sent with POST, drawn into the image and never stored. Without one,
   the lister gets their initial in a green circle.
   The image is made as soon as the page loads (and again when the photo
   changes), so the tap can open the share sheet straight away: phones only
   allow that right after a tap.
3. On a phone, the button copies the listing's link, then opens the share
   sheet with the image; the person picks Instagram, then Story. On a laptop,
   the image downloads.
4. Instagram lets only native apps attach a link to a story, so the page tells
   people to add the link with Instagram's Link sticker and shows it with a
   Copy button.
5. GA4 event `story_share` (method: `share_sheet` or `download`, owner:
   true/false).

## Not now

- Attaching the link automatically (needs a native app and a Meta app ID).
- Story images for sublets from other sites: they aren't ours to promote.
- A short link (`gable.fit/s/abc`) to read off the image.
