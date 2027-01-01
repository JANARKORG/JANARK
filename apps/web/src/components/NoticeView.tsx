"use client";

import { RichText, Backlinks } from "@/components/communication/Editor";
import { PostDetail, PostTitle } from "@/components/PostDetail";
import { useEffect, useState } from "react";
import { DemoBadge } from "@/components/Ui";
import { AuthorLink } from "@/components/AuthorLink";
import { EngageBar } from "@/components/EngageBar";
import { MediaViewer } from "@/components/MediaViewer";
import type { MediaType } from "@/lib/media";

type NoticeData = {
  id: string;
  title: string;
  description: string;
  target: string;
  targetDetail?: string | null;
  author: string;
  authorAnonId?: string | null;
  signatures: number;
  mediaUrl?: string | null;
  mediaType?: string | null;
  createdAt: string;
};

export function NoticeView({ id }: { id: string }) {
  const [notice, setNotice] = useState<NoticeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/notices/${id}`, { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Not found");
        setNotice({
          ...data.notice,
          createdAt: String(data.notice.createdAt).slice(0, 10),
        });
        setError(null);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return <p className="p-6 text-muted">Loading notice…</p>;
  }

  if (error || !notice) {
    return (
      <p className="p-6 text-muted">
        Notice not found{error ? `: ${error}` : ""}.
      </p>
    );
  }

  return (
    <PostDetail category="Notice">
      <article className="space-y-5">
        <div>
          <div className="my-2 flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-muted">
              {notice.target}
              {notice.targetDetail ? ` · ${notice.targetDetail}` : ""}
            </span>
            <DemoBadge />
          </div>
          <PostTitle>
            {notice.title}
          </PostTitle>
          <p className="mt-3 text-sm text-muted [&_a]:font-semibold [&_a]:text-navy">
            Raised by{" "}
            <AuthorLink anonId={notice.authorAnonId} label={notice.author} /> ·{" "}
            {notice.createdAt}
          </p>
          <p className="mt-4 whitespace-pre-wrap text-base leading-relaxed text-navy/90">
            <RichText formatted text={notice.description}/>
          </p>
<Backlinks kind="notice" id={notice.id}/>
          {notice.mediaUrl ? (
            <div className="mt-4 overflow-hidden rounded-lg bg-navy/5">
              <MediaViewer
                url={notice.mediaUrl}
                mediaType={(notice.mediaType as MediaType) ?? undefined}
                alt={notice.title}
              />
            </div>
          ) : null}
        </div>

        <EngageBar detail className="border-t border-line pt-2"
          targetType="notice"
          targetId={notice.id}
          sharePath={`/notice/${notice.id}`}
          shareTitle={notice.title}
          shareText={`Notice on Janark: ${notice.title}`}
        />
      </article>
    </PostDetail>
  );
}
