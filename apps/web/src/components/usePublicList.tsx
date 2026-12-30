"use client";

import { useCallback, useEffect, useState } from "react";

type Snapshot<T, Meta> = {
  key: string;
  items: T[];
  meta?: Meta;
  failed: boolean;
  loading: boolean;
};

// Reject incomplete rows before the page renders count fields or builds links.
function validRow(field: string, row: unknown) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return false;
  const item = row as Record<string, unknown>;
  const text = (key: string) => typeof item[key] === "string";
  const count = (key: string) => Number.isSafeInteger(item[key]) && Number(item[key]) >= 0;
  if (field === "hashtags") return text("tag") && count("count");
  if (field === "notices") return text("id") && text("title") && (item.description == null || text("description"));
  if (field === "people") return text("anonId") && text("label") && count("followers") &&
    Array.isArray(item.posts) && item.posts.every(post => typeof post?.href === "string" && typeof post.title === "string");
  if (!text("id") || !text("title")) return false;
  switch (field) {
    case "posts": return text("href") && text("type") && (!item.tags || Array.isArray(item.tags));
    case "demands": return count("supportCount") && text("body");
    case "reports": return text("body") && text("locationLevel");
    case "proposals": return text("description") && count("totalVotes");
    case "memes": return text("imageUrl");
    default: return false;
  }
}

// Data, errors and loading state belong to a single query. A refresh may
// retain the same query's last good data, never another query's results.
export function usePublicList<T, Meta = unknown>(url: string, field: string, pollMs = 0, owner = "") {
  const key = JSON.stringify([url, owner]);
  const [snapshot, setSnapshot] = useState<Snapshot<T, Meta>>();
  const [attempt, setAttempt] = useState(0);
  const load = useCallback(() => setAttempt(n => n + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    let current = true;
    let poll: number | undefined;
    async function read() {
      setSnapshot(old => old?.key === key
        ? { ...old, loading: true }
        : { key, items: [], loading: true, failed: false });
      try {
        const res = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error();
        const data = await res.json();
        const items = data?.[field];
        if (!Array.isArray(items) || !items.every(item => validRow(field, item))) throw new Error();
        if (current) setSnapshot({key, items, meta: data, loading: false, failed: false});
      } catch {
        if (current) setSnapshot(old => old && { ...old, loading: false, failed: true });
      } finally {
        window.clearTimeout(timeout);
        if (current && pollMs) poll = window.setTimeout(load, pollMs);
      }
    }
    void read();
    return () => {
      current = false;
      controller.abort();
      window.clearTimeout(timeout);
      window.clearTimeout(poll);
    };
  }, [url, key, field, attempt, load, pollMs]);

  const update = (change: (items: T[]) => T[]) =>
    setSnapshot(old => old?.key === key ? { ...old, items: change(old.items) } : old);
  const view = snapshot?.key === key ? snapshot : undefined;
  const failed = !!view?.failed;
  const items = view?.items ?? [];
  const loading = view?.loading ?? true;
  const failure = failed ? (
    <div role="alert" className="my-3 text-sm text-danger">
      {items.length ? "Refresh failed. Showing earlier results." : "Results temporarily unavailable."}{" "}
      <button type="button" disabled={loading} className="underline" onClick={load}>
        {loading ? "Retrying…" : "Retry"}
      </button>
    </div>
  ) : null;
  return { items, meta: view?.meta, update, load, failure, loading };
}
