"use client";

import { Editor } from "@/components/communication/Editor";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useCreateDraft } from "./useCreateDraft";
import { DraftSessionCheck, useAuth, useHydratedSession } from "@/components/AuthModal";
import {
  CivicCreateShell,
  createBodyClass,
  createQuietInputClass,
} from "@/components/CivicCreateShell";
import { MediaAttach } from "@/components/MediaAttach";
import { useCivicPostTermsAccept } from "@/components/useCivicPostTermsAccept";
import { termsPayload } from "@/lib/civic-post-terms";
import { portalHref } from "@/lib/paths";

export function CreateMemeComposer() {
  const { sessionReady, session } = useHydratedSession();
  if (!sessionReady) return <DraftSessionCheck />;
  return <MemeDraft key={session?.anonId ?? "guest"} />;
}

const empty = { title: "", caption: "", imageUrl: "", tags: "#janark" };

function MemeDraft() {
  const router = useRouter();
  const { ensureAuth } = useAuth();
  const { draft, patch, draftNote, saveDraftNow, clearDraft } =
    useCreateDraft("janark-meme-draft-v1", empty);
  const { title, caption, imageUrl, tags } = draft;
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useCivicPostTermsAccept();

  async function onPublish(e: FormEvent) {
    e.preventDefault();
    const voterKey = ensureAuth("post a meme");
    if (!voterKey) return;
    if (!acceptedTerms) {
      setError("Accept the Civic Posting Terms to publish.");
      return;
    }
    if (!title.trim() || !imageUrl.trim()) {
      setError("Title and media are required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/memes", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          caption: caption.trim() || undefined,
          imageUrl: imageUrl.trim(),
          tags: tags
            .split(/[\s,]+/)
            .map((t) => t.replace(/^#/, "").trim())
            .filter(Boolean),
          voterKey,
          ...termsPayload(acceptedTerms),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not post meme");
      const id = data.meme?.id as string | undefined;
      if (!id) throw new Error("Publication could not be confirmed.");
      clearDraft();
      router.push(portalHref(`/memes/${id}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post meme");
    } finally {
      setSaving(false);
    }
  }

  return (
    <CivicCreateShell
      mediaKind="Meme" uploading={uploading}
      intent="Post a meme"
      support="Add at least one hashtag. Drafts keep text and attached media links in this tab. Reattach any file that has not finished uploading."
      backHref={portalHref("/memes")}
      backLabel="Memes"
      error={error}
      onSubmit={onPublish}
      hasPreviewContent={title.trim().length > 2}
      preview={
        title.trim() ? (
          <p className="font-display text-xl text-navy">{title.trim()}</p>
        ) : null
      }
      acceptedTerms={acceptedTerms}
      onAcceptedChange={setAcceptedTerms}
      termsId="meme-terms"
      draftNote={draftNote}
      onSaveDraft={saveDraftNow}
      publishLabel="Publish meme"
      publishing={saving}
      canPublish={
        !uploading &&
        acceptedTerms && Boolean(title.trim() && imageUrl.trim())
      }
    >
      <input
        value={title}
        onChange={(e) => patch({ title: e.target.value })}
        placeholder="Title"
        className={createQuietInputClass}
        maxLength={120}
      />
      <Editor
        value={caption}
        onChange={(e) => patch({ caption: e.target.value })}
        placeholder="Caption (optional)"
        rows={3}
        className={createBodyClass}
      />
      <MediaAttach onUploading={setUploading} value={imageUrl} onChange={(imageUrl) => patch({ imageUrl })} label="Meme media" required />
      <input
        value={tags}
        onChange={(e) => patch({ tags: e.target.value })}
        placeholder="Hashtags (#janark #roads)"
        className={createQuietInputClass}
      />
    </CivicCreateShell>
  );
}
