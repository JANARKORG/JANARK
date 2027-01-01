"use client";
import { CivicPostComposer } from "@/components/CivicPostComposer";

import { Editor } from "@/components/communication/Editor";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCreateDraft } from "@/components/useCreateDraft";
import { DraftSessionCheck, useHydratedSession, useAuth } from "@/components/AuthModal";
import { HashtagInput } from "@/components/HashtagInput";
import { MediaAttach } from "@/components/MediaAttach";
import { useCivicPostTermsAccept } from "@/components/useCivicPostTermsAccept";
import { termsPayload } from "@/lib/civic-post-terms";
import { portalHref } from "@/lib/paths";

export default function NewDiscussionPage() {
  const {sessionReady, session} = useHydratedSession();
  if (!sessionReady) return <DraftSessionCheck />;
  return <DiscussionDraft key={session?.anonId ?? "guest"} />;
}

const empty = { title: "", body: "", kind: "opinion", mediaUrl: "", hashtags: [] as string[] };

function DiscussionDraft() {
  const router = useRouter();
  const { ensureAuth } = useAuth();
  const { draft, patch, draftNote, saveDraftNow, clearDraft } =
    useCreateDraft("janark-discussion-draft-v1", empty);
  const { title, body, kind, mediaUrl, hashtags } = draft;
  const [error, setError] = useState<string | null>(null);
  const [uploading,setUploading]=useState(false);
  const [saving, setSaving] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useCivicPostTermsAccept();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!acceptedTerms) {
      setError("Accept the Civic Posting Terms & Conditions to publish.");
      return;
    }
    const voterKey = ensureAuth("start a discussion");
    if (!voterKey) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/discussions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          mediaUrl: mediaUrl.trim() || undefined,
          hashtags,
          author: "Anonymous citizen",
          kind,
          voterKey,
          website: "",
          ...termsPayload(acceptedTerms),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to post");
        return;
      }
      const href =
        typeof data.discussion?.href === "string"
          ? data.discussion.href
          : data.discussion?.publicId
            ? `/p/${data.discussion.publicId}`
            : "/feed";
      if (!data.discussion?.id || !data.discussion.publicId || href !== "/p/" + data.discussion.publicId) {
        setError("Publishing could not be confirmed. Check your profile before retrying.");
        return;
      }
      clearDraft();
      router.push(portalHref(href));
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  return <CivicPostComposer data={{uploading,type:"Discussion",title:draft.title,body:draft.body,hashtags:draft.hashtags,mediaUrl:draft.mediaUrl,update:text=>patch({body:text}),discard:()=>{clearDraft();window.location.reload()}}} intent="Discussion" termsId="posting-terms"
    onSubmit={onSubmit} acceptedTerms={acceptedTerms} onAcceptedChange={setAcceptedTerms}
    draftNote={draftNote} onSaveDraft={saveDraftNow} publishing={saving} error={error}
    publishLabel="Publish discussion" canPublish={acceptedTerms && !!title.trim() && !!body.trim()}
    preview={<><strong>{title}</strong><p>{kind}</p></>}>
    <div className="space-y-4"><label className="block">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
            Topic
          </span>
          <input
            required
            value={title}
            onChange={(e) => patch({ title: e.target.value })}
            placeholder="What should people talk about?"
            className="mt-1.5 w-full border border-line bg-white px-3 py-2 text-navy outline-none focus:border-amber"
          />
        </label>

        <label className="block">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
            Kind
          </span>
          <select
            value={kind}
            onChange={(e) => patch({ kind: e.target.value })}
            className="mt-1.5 w-full border border-line bg-white px-3 py-2 text-navy"
          >
            <option value="opinion">Opinion</option>
            <option value="evidence">Evidence</option>
            <option value="news">News</option>
          </select>
        </label>

        <div><label htmlFor="post-body">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
            Your thoughts
          </span>
          </label><Editor composer id="post-body"
            required
            rows={5}
            value={body}
            onChange={(e) => patch({ body: e.target.value })}
            placeholder="Share a fact, news, or opinion…"
            className="mt-1.5 w-full border border-line bg-white px-3 py-2 text-navy outline-none focus:border-amber"
          />
        </div>

        <MediaAttach onUploading={setUploading} value={mediaUrl} onChange={mediaUrl => patch({ mediaUrl })} />
        <HashtagInput value={hashtags} onChange={hashtags => patch({ hashtags })} />
      <small>{title.length} title characters · {body.length} description characters</small>
    </div>
  </CivicPostComposer>;
}
