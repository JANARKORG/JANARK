"use client";

import { AttachmentImage } from "./AttachmentImage";
import { useState } from "react";

/** Feed media with optional sensitive blur (Settings → Feed & content). */
export function FeedMediaPreview({
  mediaUrl,
  alt,
  mediaType,
  blur,
}: {
  mediaUrl: string;
  alt: string;
  mediaType?: string | null;
  blur?: boolean;
}) {
  const [revealed, setRevealed] = useState(!blur);
  const soft = blur && !revealed;

  return (
    <div
      className="relative mt-3 overflow-hidden rounded-lg bg-navy/5 sm:float-right sm:ml-5 sm:w-[33%] sm:[&_img]:aspect-[4/3] sm:[&_video]:aspect-[4/3]"
      onClick={(e) => e.preventDefault()}
    >
      {mediaType === "video" ? (
        <video
          src={mediaUrl}
          controls={revealed}
          playsInline
          preload="metadata"
          className={`relative z-10 max-h-64 w-full object-contain transition ${soft ? "scale-105 blur-xl" : ""}`}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <AttachmentImage
          key={mediaUrl}
          url={mediaUrl}
          alt={alt}
          className={`max-h-64 w-full object-contain transition ${soft ? "scale-105 blur-xl" : ""}`}
        />
      )}
      {soft ? (
        <button
          type="button"
          className="absolute inset-0 z-10 flex items-center justify-center bg-chrome/40 text-sm font-medium text-on-chrome"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setRevealed(true);
          }}
        >
          Sensitive media — tap to reveal
        </button>
      ) : null}
    </div>
  );
}
