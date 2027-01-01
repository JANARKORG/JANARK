"use client";

import { draftKey, sessionVerified } from "@/lib/draft-storage";
import { useAuth } from "./AuthModal";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Local draft autosave for civic create composers.
 */
export function useCreateDraft<T extends object>(name: string, empty: T) {
  const { session } = useAuth();
  const owner = session?.anonId ?? null;
  const key = draftKey(name, owner);
  const cleared = useRef(false);
  const [draft, setDraft] = useState<T>(empty);
  const [hydrated, setHydrated] = useState(false);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const lastSaved = useRef<string | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<T>;
        const restored = { ...empty, ...parsed };
        lastSaved.current = JSON.stringify(restored);
        setDraft(restored);
        setDraftNote("Draft restored · This tab");
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- empty is stable module const
  }, [key]);

  const saveDraftNow = useCallback(() => {
    if (!hydrated || cleared.current) return;
    try {
      const value = JSON.stringify(draft);
      sessionStorage.setItem(key, value);
      if (lastSaved.current !== null || value !== JSON.stringify(empty)) setDraftNote("Saved in this tab · "+new Date().toLocaleTimeString());
      lastSaved.current = value;
    } catch {
      setDraftNote("Draft not saved. Copy your text before leaving or retry Save draft.");
    }
  }, [draft, hydrated, key, empty]);

  // Persist each committed edit while its owner is mounted. An unmount flush
  // could recreate drafts that were deliberately removed during logout.
  useEffect(() => {
    if (JSON.stringify(draft) !== lastSaved.current) saveDraftNow();
  }, [draft, saveDraftNow]);

  useEffect(() => {
    if (!draftNote?.includes("not saved")) return;
    const warn=(event:BeforeUnloadEvent)=>event.preventDefault();
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  }, [draftNote]);

  const patch = useCallback((partial: Partial<T>) => {
    setDraft((prev) => ({ ...prev, ...partial }));
  }, []);

  // Only the currently mounted guest composer follows a successful same-tab OTP.
  useEffect(() => {
    if (owner || !hydrated) return;
    function transfer(event: Event) {
      const id = (event as CustomEvent<{ anonId?: string }>).detail?.anonId;
      if (!id || cleared.current) return;
      try {
        const destination = draftKey(name, id);
        if (sessionStorage.getItem(destination) !== null) return;
        sessionStorage.setItem(destination, JSON.stringify(draft));
        sessionStorage.removeItem(key);
      } catch { /* Storage disabled. */ }
    }
    window.addEventListener(sessionVerified, transfer);
    return () => window.removeEventListener(sessionVerified, transfer);
  }, [owner, hydrated, name, key, draft]);

  const clearDraft = useCallback(() => {
    cleared.current = true;
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }, [key]);

  return {
    storageKey: key,
    draft,
    setDraft,
    patch,
    hydrated,
    draftNote,
    saveDraftNow,
    clearDraft,
  };
}
