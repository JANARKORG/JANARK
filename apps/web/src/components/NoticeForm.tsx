"use client";
import { CivicPostComposer } from "@/components/CivicPostComposer";

import { Editor } from "@/components/communication/Editor";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {useCreateDraft} from "./useCreateDraft";
import { DraftSessionCheck,useHydratedSession,useAuth } from "@/components/AuthModal";
import { HashtagInput } from "@/components/HashtagInput";
import { MediaAttach } from "@/components/MediaAttach";
import { useCivicPostTermsAccept } from "@/components/useCivicPostTermsAccept";
import { termsPayload } from "@/lib/civic-post-terms";
import { portalHref } from "@/lib/paths";

const TARGETS = [
  { value: "national", label: "National / Union" },
  { value: "state", label: "State" },
  { value: "district", label: "District" },
  { value: "institution", label: "Institution / Body" },
] as const;

const empty={title:"",description:"",mediaUrl:"",hashtags:[] as string[],target:"national",targetDetail:""};
export function NoticeForm(){
 const {sessionReady,session}=useHydratedSession();
 return sessionReady?<NoticeDraft key={session?.anonId??"guest"}/>:<DraftSessionCheck/>;
}
function NoticeDraft(){
  const router = useRouter();
  const { ensureAuth } = useAuth();
  const {draft,patch,draftNote,saveDraftNow,clearDraft}=useCreateDraft("janark-notice-draft-v1",empty);
  const {title,description,mediaUrl,hashtags,target,targetDetail}=draft;
  const [error, setError] = useState<string | null>(null);
  const [uploading,setUploading]=useState(false);
  const [saving, setSaving] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useCivicPostTermsAccept();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    if (!acceptedTerms) {
      setError("Accept the Civic Posting Terms & Conditions to publish.");
      return;
    }
    const voterKey = ensureAuth("publish this notice");
    if (!voterKey) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/notices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          mediaUrl: mediaUrl.trim() || undefined,
          hashtags,
          target,
          targetDetail: targetDetail.trim() || undefined,
          voterKey,
          website: "",
          ...termsPayload(acceptedTerms),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not publish notice");
        return;
      }
      if(!data.notice?.id)throw Error();
      clearDraft();
      router.push(portalHref(`/notice/${data.notice.id}`));
    } catch {
      setError("Network error — check the database connection.");
    } finally {
      setSaving(false);
    }
  }

  return <CivicPostComposer data={{uploading,type:"Notice",title:draft.title,body:draft.description,hashtags:draft.hashtags,mediaUrl:draft.mediaUrl,update:text=>patch({description:text}),discard:()=>{clearDraft();window.location.reload()}}} intent="Notice" termsId="posting-terms"
    onSubmit={onSubmit} acceptedTerms={acceptedTerms} onAcceptedChange={setAcceptedTerms}
    draftNote={draftNote} onSaveDraft={saveDraftNow} publishing={saving} error={error}
    publishLabel="Publish notice" canPublish={acceptedTerms && !!title.trim() && !!description.trim()}
    preview={<><strong>{title}</strong><p>{target} {targetDetail}</p></>}>
    <div className="space-y-4"><label className="block">
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">
          Title
        </span>
        <input
          required
          value={title}
          onChange={(e) => patch({title:e.target.value})}
          className="w-full border border-line bg-white px-3 py-2.5 text-navy outline-none focus:border-amber"
          placeholder="What needs attention?"
        />
      </label>

      <div><label htmlFor="post-body">
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">
          Description
        </span>
        </label><Editor composer id="post-body"
          required
          rows={6}
          value={description}
          onChange={(e) => patch({description:e.target.value})}
          className="w-full border border-line bg-white px-3 py-2.5 text-navy outline-none focus:border-amber"
          placeholder="Facts, context, and what you want citizens to notice…"
        />
      </div>

      <MediaAttach onUploading={setUploading} value={mediaUrl} onChange={mediaUrl=>patch({mediaUrl})} />
      <HashtagInput value={hashtags} onChange={hashtags=>patch({hashtags})} />

      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">
          Target
        </span>
        <select
          value={target}
          onChange={(e) => patch({target:e.target.value})}
          className="w-full border border-line bg-white px-3 py-2.5 text-navy outline-none focus:border-amber"
        >
          {TARGETS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">
          Target detail
        </span>
        <input
          value={targetDetail}
          onChange={(e) => patch({targetDetail:e.target.value})}
          className="w-full border border-line bg-white px-3 py-2.5 text-navy outline-none focus:border-amber"
          placeholder="e.g. District collector, State health dept…"
        />
      </label>
      <small>{title.length} title characters · {description.length} description characters</small>
    </div>
  </CivicPostComposer>;
}
