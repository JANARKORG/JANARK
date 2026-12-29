"use client";

import { PostDetail, PostTitle } from "@/components/PostDetail";
import { IconFlame, IconMapPin, IconMegaphone, IconUser } from "@/components/Icons";
import { AttachmentImage } from "@/components/AttachmentImage";
import { AuthorLink } from "@/components/AuthorLink";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { FeedEngage } from "@/components/FeedEngage";
import { AdSlot } from "@/components/ads/AdSlot";
import { OwnContentMenu } from "@/components/OwnContentMenu";
import { portalHref } from "@/lib/paths";

type Share = {
  id: string;
  publicId?: string | null;
  caption: string;
  mediaUrl: string;
  mediaType?: string | null;
  locationLabel?: string | null;
  city?: string | null;
  issueSlug?: string | null;
  petitionId?: string | null;
  authorLabel: string;
  authorAnonId?: string | null;
  createdAt: string;
};

// Shares have one caption. Split only at a natural boundary and retain all the text.
function captionParts(caption: string) {
  const text = caption.trim();
  const firstLine = text.split("\n", 1)[0].trim();
  const sentence = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("en", { granularity: "sentence" }).segment(firstLine).containing(0)?.segment.trim()
    : undefined;
  const title = firstLine.length <= 120 && firstLine !== text ? firstLine : sentence || firstLine;
  if (!title || title.length > 120) return { title: "Community post", description: text };
  return { title, description: text.slice(title.length).trim() };
}

export default function ShareDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [share, setShare] = useState<Share | null>(null);
  const [isMine, setIsMine] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedId, setFeedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const res = await fetch(`/api/shares/${id}`, {
      cache: "no-store",
      credentials: "same-origin",
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Not found");
      return;
    }
    setShare(data.share);
    setIsMine(Boolean(data.isMine));
    if (data.feedPostId) setFeedId(String(data.feedPostId));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-muted">{error}</p>
        <Link href={portalHref("/")} className="mt-4 inline-block text-link">
          Back to feed
        </Link>
      </div>
    );
  }

  if (!share) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center text-muted">
        Loading…
      </div>
    );
  }

  const place =
    share.locationLabel ||
    [share.city].filter(Boolean).join(", ") ||
    null;

  const { title, description } = captionParts(share.caption);
  return (
    <PostDetail category="Community post">
      <article className="mt-2">
        <header>
          <PostTitle>{title}</PostTitle>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
            <span className="inline-flex min-w-0 items-center gap-2">
              <span className="grid shrink-0 place-items-center text-link">
                <IconUser />
              </span>
              <AuthorLink anonId={share.authorAnonId} label={share.authorLabel}
                className="text-sm font-semibold text-navy hover:underline" />
            </span>
            {place && <span className="inline-flex items-center gap-1"><IconMapPin className="size-3.5 shrink-0" />{place}</span>}
            <time dateTime={share.createdAt}>{new Date(share.createdAt).toLocaleString("en-IN", {
              day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
            })}</time>
          </div>
        </header>

        {share.mediaUrl && (
          <figure className="mt-4 overflow-hidden rounded-lg bg-navy/5">
            {share.mediaType === "video" ? (
              <video src={share.mediaUrl} controls playsInline preload="metadata"
                className="max-h-[60svh] w-full object-contain" />
            ) : (
              <AttachmentImage key={share.mediaUrl} url={share.mediaUrl} alt="Community post attachment"
                className="max-h-[60svh] w-full object-contain" />
            )}
          </figure>
        )}
        {description && (
          <p className="mt-4 max-w-[72ch] whitespace-pre-wrap text-base leading-relaxed text-foreground">{description}</p>
        )}

        <OwnContentMenu
          className="mt-4"
          endpoint={`/api/shares/${share.id}`}
          authorAnonId={share.authorAnonId}
          isMine={isMine}
          fields={{ caption: share.caption }}
          labels={{ caption: "Caption" }}
          onUpdated={(data) => {
            const d = data as { share?: Share; isMine?: boolean };
            if (d.share) setShare(d.share);
            if (d.isMine) setIsMine(true);
          }}
          onDeleted={() => router.push(portalHref("/"))}
        />

        {(share.issueSlug || share.petitionId) && (
          <nav aria-label="Related civic action" className="mt-4 flex flex-wrap gap-2">
            {share.issueSlug && (
              <Link href={portalHref(`/issues/${share.issueSlug}`)}
                className="inline-flex items-center gap-1 rounded-md bg-navy/5 px-2 py-2.5 sm:gap-2 sm:px-3 text-xs font-semibold transition hover:bg-navy/10">
                <IconFlame /> Related issue <span aria-hidden className="hidden sm:inline">→</span>
              </Link>
            )}
            {share.petitionId && (
              <Link href={portalHref(`/petitions/${share.petitionId}`)}
                className="inline-flex items-center gap-1 rounded-md bg-amber/15 px-2 py-2.5 sm:gap-2 sm:px-3 text-xs font-semibold transition hover:bg-amber/25">
                <IconMegaphone /> Linked petition <span aria-hidden className="hidden sm:inline">→</span>
              </Link>
            )}
          </nav>
        )}

        <div className="mt-4 border-t border-line pt-2">
          <FeedEngage
            post={{
              id: feedId || share.id,
              publicId: share.publicId,
              type: "share",
              refId: share.id,
              title: share.caption.slice(0, 120),
              href: `/share/${share.id}`,
              tags: ["share", "community"],
            }}
            compact={false}
          />
        </div>
      </article>

      <AdSlot placement="post-bottom" className="share-ad" />

    </PostDetail>
  );
}
