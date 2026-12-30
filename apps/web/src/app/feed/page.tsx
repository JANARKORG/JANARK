"use client";

import { usePublicList } from "@/components/usePublicList";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { FeedCard } from "@/components/Ui";
import {
  FeedAdBreak,
  useFeedAdBreakIndexes,
} from "@/components/ads/FeedAdBreak";
import { FeedEngage } from "@/components/FeedEngage";
import { portalHref } from "@/lib/paths";

type Post = {
  authorAnonId?: string | null;
  id: string;
  publicId?: string | null;
  type: string;
  title: string;
  excerpt: string;
  href: string;
  meta: string;
  votes?: number;
  hot?: boolean;
  refId?: string | null;
  mediaUrl?: string | null;
  mediaType?: string | null;
};

export default function FeedPage() {
  return <Suspense fallback={<p role="status">Loading feed…</p>}><FeedResults /></Suspense>;
}

function FeedResults() {
  const query = useSearchParams().get("q")?.trim() ?? "";
  const endpoint = query ? "/api/feed?" + new URLSearchParams({ q: query }) : "/api/feed";
  const { items: posts, loading, failure } = usePublicList<Post>(endpoint, "posts", 15000);

  const adBreaks = useFeedAdBreakIndexes(posts.length);

  return (
    <div className="px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="sr-only">Community feed</h1>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link
          href={portalHref("/feed/new")}
          className="bg-amber px-4 py-2.5 text-sm font-semibold text-on-amber"
        >
          Start a discussion
        </Link>
      </div>

      {query && (
        <p className="mt-3 break-words text-sm">Results for “{query}”{" "}
          <Link className="underline" href={portalHref("/feed")}>Clear search</Link>
        </p>
      )}
      {failure}

      <div className="mt-4">
        {loading && posts.length === 0 && (
          <p className="border-t border-line py-8 text-sm text-muted">
            Loading community posts…
          </p>
        )}
        {!failure && !loading && !posts.length && query && <p>No matching community posts.</p>}
        {!failure && !loading && !query && posts.length === 0 && (
          <p className="border-t border-line py-8 text-sm text-muted">
            No community posts yet.{" "}
            <Link
              href={portalHref("/feed/new")}
              className="text-link hover:underline"
            >
              Start a discussion
            </Link>
            .
          </p>
        )}
        <div className="divide-y divide-line border-t border-line">
          {posts.map((item, index) => (
            <div key={item.id}>
              <FeedAdBreak index={index} breakIndexes={adBreaks} />
              <div className="py-4">
                <FeedCard {...item} />
                <div className="mt-2">
                  <FeedEngage post={item} compact />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
