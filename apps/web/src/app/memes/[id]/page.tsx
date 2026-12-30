"use client";

import { PostDetail } from "@/components/PostDetail";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { getVoterKey } from "@/lib/client-id";
import { AdSlot } from "@/components/ads/AdSlot";
import { MemeCard, type MemeCardData } from "@/components/MemeCard";
import { portalHref } from "@/lib/paths";

export default function MemeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [meme, setMeme] = useState<MemeCardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const res = await fetch(
      `/api/memes/${id}?voterKey=${encodeURIComponent(getVoterKey())}`,
      { cache: "no-store" },
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Not found");
      return;
    }
    setMeme(data.meme);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-muted">{error}</p>
        <Link href={portalHref("/")} className="mt-4 inline-block text-link">
          Back home
        </Link>
      </div>
    );
  }

  if (!meme) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center text-muted">
        Loading…
      </div>
    );
  }

  return (
    <PostDetail category="Meme">
      <MemeCard meme={meme} detail />
      {meme.sourceUrl && (
        <p className="mt-4 text-sm text-muted">
          Source:{" "}
          <a
            href={meme.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link hover:underline"
          >
            original link
          </a>
        </p>
      )}
      <AdSlot placement="post-bottom" className="share-ad" />
    </PostDetail>
  );
}
