"use client";

import Image from "next/image";
import { useState } from "react";

type Props = { url: string; alt: string; className: string };

export function AttachmentImage({ url, alt, className }: Props) {
  const [problem, setProblem] = useState<"pixel" | "failed" | null>(null);
  if (problem) {
    return (
      <span className="flex w-full flex-col items-center justify-center gap-2 bg-sand p-4 text-xs text-muted">
        <Image
          src="/logo/JanarkNLogoBlueWithMen.png"
          alt=""
          width={320}
          height={180}
          sizes="(max-width: 400px) 70vw, 320px"
          className="h-auto w-full max-w-xs opacity-30"
        />
        {problem === "pixel" ? "Image placeholder" : "Image unavailable"}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} className={className} loading="lazy"
      onLoad={({ currentTarget }) => {
        if (currentTarget.naturalWidth === 1 && currentTarget.naturalHeight === 1) setProblem("pixel");
      }}
      onError={() => setProblem("failed")}
    />
  );
}
