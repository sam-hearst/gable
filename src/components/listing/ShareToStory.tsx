"use client";

import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";

// "Share to your Instagram story", like Strava's activity cards. The listing's
// story image (/sublet/[id]/story) is made ahead of time, so tapping the
// button can open the phone's share sheet straight away (phones only allow
// that right after a tap). The poster picks Instagram, then Story. Instagram
// doesn't let a website attach a link, so we copy it and say how to add it
// with Instagram's Link sticker. Where the browser can't share files (most
// laptops), the image downloads instead.
//
// They can add their own photo: the browser shrinks it to a small JPEG (which
// also turns an iPhone's HEIC into something we can draw) and sends it to be
// drawn into the image. It isn't saved anywhere.
const FACE_PX = 360;

async function toSmallJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FACE_PX;
  // Center square crop.
  canvas
    .getContext("2d")!
    .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, FACE_PX, FACE_PX);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", 0.85),
  );
}

export function ShareToStory({ id, firstName, isOwner }: { id: string; firstName: string; isOwner: boolean }) {
  const [face, setFace] = useState<Blob | null>(null);
  const [faceUrl, setFaceUrl] = useState<string | null>(null);
  const [image, setImage] = useState<File | null>(null);
  const [state, setState] = useState<"idle" | "working" | "shared" | "downloaded" | "error">("idle");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const link = typeof window === "undefined" ? `/sublet/${id}` : `${window.location.origin}/sublet/${id}`;

  // Make the story image now, and again whenever the photo changes.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let res: Response;
        if (face) {
          const body = new FormData();
          body.append("face", face, "face.jpg");
          res = await fetch(`/sublet/${id}/story`, { method: "POST", body });
        } else {
          res = await fetch(`/sublet/${id}/story`);
        }
        if (!res.ok) throw new Error(res.status === 400 ? await res.text() : "We couldn't make the story image.");
        const file = new File([await res.blob()], `gable-${firstName.toLowerCase()}-sublet.png`, { type: "image/png" });
        if (!cancelled) setImage(file);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "We couldn't make the story image.");
          setState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [face, id, firstName]);

  async function pickFace(file: File | undefined) {
    if (!file) return;
    try {
      const small = await toSmallJpeg(file);
      if (faceUrl) URL.revokeObjectURL(faceUrl);
      setFaceUrl(URL.createObjectURL(small));
      setImage(null);
      setFace(small);
      setState("idle");
    } catch {
      setError("That photo didn't work. Try a different one.");
      setState("error");
    }
  }

  function removeFace() {
    if (faceUrl) URL.revokeObjectURL(faceUrl);
    setFaceUrl(null);
    setImage(null);
    setFace(null);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function share() {
    if (!image) return;
    // Copy while we still have the tap, then open the share sheet right away.
    const copying = copyLink();
    if (navigator.canShare?.({ files: [image] })) {
      try {
        await navigator.share({ files: [image] });
      } catch (e) {
        // Closing the share sheet isn't an error.
        if (e instanceof DOMException && e.name === "AbortError") return;
        setError("Your phone didn't open the share sheet. Try again.");
        return setState("error");
      }
      await copying;
      trackEvent("story_share", { method: "share_sheet", owner: String(isOwner), photo: String(Boolean(face)) });
      setState("shared");
    } else {
      await copying;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(image);
      a.download = image.name;
      a.click();
      URL.revokeObjectURL(a.href);
      trackEvent("story_share", { method: "download", owner: String(isOwner), photo: String(Boolean(face)) });
      setState("downloaded");
    }
  }

  const label = isOwner ? "Share your place to your Instagram story" : "Share to your Instagram story";

  return (
    <div className="story-share">
      <div className="story-share-face">
        {faceUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={faceUrl} alt="Your photo for the story" width={44} height={44} />
        ) : (
          <span className="story-share-face-empty" aria-hidden="true">
            {isOwner ? firstName.slice(0, 1).toUpperCase() : "+"}
          </span>
        )}
        <div>
          <b>{isOwner ? "Check out my place" : "Found this sublet on Gable"}</b>
          <small>
            {faceUrl ? "Your photo goes next to this on the story. We don't save it." : "Add your photo to the story if you like."}
          </small>
        </div>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            void pickFace(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {faceUrl ? (
          <button type="button" className="btn btn-sm btn-secondary" onClick={removeFace}>
            Remove
          </button>
        ) : (
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => picker.current?.click()}>
            Add photo
          </button>
        )}
      </div>

      {/* Said before the tap: once Instagram is open, this page is out of sight. */}
      <ol className="story-share-steps">
        <li>
          Tap the button, then choose <b>Instagram</b> and <b>Story</b>.
        </li>
        <li>
          In Instagram, tap the sticker button and choose <b>Link</b>.
        </li>
        <li>
          Paste the link (we copy it for you), put it above the card, and post.
        </li>
      </ol>

      <button type="button" className="btn btn-secondary cta-full" onClick={share} disabled={!image}>
        {image ? label : "Making your story…"}
      </button>

      {state === "error" ? (
        <p className="story-share-note">{error}</p>
      ) : state === "shared" || state === "downloaded" ? (
        <div className="story-share-note">
          <p>
            {state === "downloaded"
              ? "Saved the story image. Send it to your phone and post it to your story. "
              : "Add the link so people can open the listing. "}
            In Instagram, tap the sticker button, choose <b>Link</b>, and paste this{copied ? " (it's already copied)" : ""}:
          </p>
          <div className="story-share-link">
            <code>{link}</code>
            <button type="button" className="btn btn-sm" onClick={copyLink}>
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        </div>
      ) : (
        <p className="story-share-hint">Without the Link sticker, people can&apos;t tap through to the listing.</p>
      )}
    </div>
  );
}
