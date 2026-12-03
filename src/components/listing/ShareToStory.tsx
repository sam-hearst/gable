"use client";

import { useState } from "react";
import { trackEvent } from "@/lib/analytics";

// "Share to your Instagram story", like Strava's activity cards. It fetches
// the listing's story image (/sublet/[id]/story), copies the listing's link,
// then opens the phone's share sheet with the image, where the poster picks
// Instagram, then Story. Instagram doesn't let a website attach a link, so we
// copy it first and say how to add it with Instagram's Link sticker. Where the
// browser can't share files (most laptops), the image downloads instead.
export function ShareToStory({ id, firstName, isOwner }: { id: string; firstName: string; isOwner: boolean }) {
  const [state, setState] = useState<"idle" | "working" | "shared" | "downloaded" | "error">("idle");
  const [copied, setCopied] = useState(false);
  const link = typeof window === "undefined" ? `/sublet/${id}` : `${window.location.origin}/sublet/${id}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function share() {
    setState("working");
    // Copy before the share sheet opens, while we still have the tap.
    await copyLink();
    try {
      const res = await fetch(`/sublet/${id}/story`);
      if (!res.ok) throw new Error(String(res.status));
      const file = new File([await res.blob()], `gable-${firstName.toLowerCase()}-sublet.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
        } catch (e) {
          // Closing the share sheet isn't an error.
          if (e instanceof DOMException && e.name === "AbortError") return setState("idle");
          throw e;
        }
        trackEvent("story_share", { method: "share_sheet", owner: String(isOwner) });
        setState("shared");
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(a.href);
        trackEvent("story_share", { method: "download", owner: String(isOwner) });
        setState("downloaded");
      }
    } catch {
      setState("error");
    }
  }

  return (
    <div className="story-share">
      <button type="button" className="btn btn-secondary cta-full" onClick={share} disabled={state === "working"}>
        {state === "working" ? "Making your story…" : isOwner ? "Share your place to your Instagram story" : "Share to your Instagram story"}
      </button>
      {state === "error" ? (
        <p className="story-share-note">We couldn&apos;t make the story image. Try again in a moment.</p>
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
        <p className="story-share-hint">Makes a story image of this listing. You add the link with Instagram&apos;s Link sticker.</p>
      )}
    </div>
  );
}
