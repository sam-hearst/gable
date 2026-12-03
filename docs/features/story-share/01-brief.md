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
   `ImageResponse`, no new library): the first photo, price, area, dates, room
   facts, "Checked by the Gable team", and "<Name>'s place on Gable". Brand
   colors and Plus Jakarta Sans (`assets/fonts/`, open font license). It keeps
   clear of the top and bottom 250px, which Instagram covers.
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
