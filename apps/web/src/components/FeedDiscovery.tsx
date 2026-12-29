"use client";

import Link from "next/link";
import { createContext, useContext } from "react";
import { createPortal } from "react-dom";
import { feedCardPath, resolveFeedKind } from "@/lib/feed-kind";
import { portalHref } from "@/lib/paths";

export const DiscoveryTarget = createContext<HTMLDivElement | null>(null);

type Candidate = {
  id: string; type: string; title: string; href: string; tags?: string[];
  city?: string | null; district?: string | null; state?: string | null;
  hot?: boolean; votes?: number; publicId?: string | null;
};

export function FeedDiscovery({ posts }: { posts: Candidate[] }) {
  const target = useContext(DiscoveryTarget);
  if (!target) return null;
  const ranked = posts.filter(p => p.title && p.href?.startsWith("/") && !p.href.startsWith("//"))
    .map(post => ({ post, kind: resolveFeedKind(post.type, post).kind }))
    .sort((a, b) => Number(!!b.post.hot) - Number(!!a.post.hot) ||
      (b.post.votes ?? 0) - (a.post.votes ?? 0));
  const discussion = ranked.find(r => r.kind === "discussion" && r.post.type === "discussion")?.post;
  const petition = ranked.find(r => r.kind === "petition")?.post;
  const report = ranked.find(r => r.kind === "report" && (r.post.city || r.post.district || r.post.state))?.post;
  const picks = [discussion, petition, report].filter((p): p is Candidate => !!p);
  if (!picks.length) return null;
  return createPortal(
    <section className="mt-5 border-t border-line pt-4">
      <h2 className="font-display text-xl font-semibold text-navy">From the feed</h2>
      <ul className="divide-y divide-line/70">
        {picks.map(post => (
          <li key={post.id}>
            <Link className="group block py-3" href={portalHref(feedCardPath(post))}>
              <span className="block text-[10px] font-bold uppercase tracking-widest text-link [overflow-wrap:anywhere]">
                {post === report ? `Local · ${post.city || post.district || post.state}`
                  : post === petition ? ((post.votes ?? 0) > 0 ? "Popular petition" : "Petition")
                  : post.hot ? "Trending discussion" : "Discussion"}
              </span>
              <span className="mt-1 line-clamp-3 font-display text-base font-semibold leading-snug text-navy group-hover:underline [overflow-wrap:anywhere]">
                {post.title.replace(/^\[(demand|petition|issue|crime|problem|other|notice)\]\s*/i, "")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>, target);
}
