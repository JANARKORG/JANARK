"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";

// Editing a filter replaces the current URL, without adding a Back step for each key.
export function replaceBrowseFilter(key: string, value: string) {
  const url = new URL(window.location.href);
  if (value.trim()) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}

export function useBrowseFilter(key: string, options?: readonly string[]) {
  const search = useSearchParams();
  const initial = search.get(key) ?? "";
  const [value, setValue] = useState(!options || options.includes(initial) ? initial : "");
  function update(next: string) {
    setValue(next);
    replaceBrowseFilter(key, next);
  }
  return [value, update] as const;
}
