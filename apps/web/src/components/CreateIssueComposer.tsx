"use client";
import {HashtagInput} from "./HashtagInput";
import { CivicPostComposer } from "@/components/CivicPostComposer";

import { Editor } from "@/components/communication/Editor";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DraftSessionCheck, useAuth, useHydratedSession } from "@/components/AuthModal";
import {

  CreateSpacer,
  createBodyClass,
  createQuietInputClass,
  createTitleClass,
} from "@/components/CivicCreateShell";
import { IconMapPin, IconPlus } from "@/components/Icons";
import { MediaAttach } from "@/components/MediaAttach";
import { useCreateDraft } from "@/components/useCreateDraft";
import { useCivicPostTermsAccept } from "@/components/useCivicPostTermsAccept";
import { termsPayload } from "@/lib/civic-post-terms";
import {
  MORE_CATEGORIES,
  PRIMARY_CATEGORIES,
  detectIssueHints,
} from "@/lib/issue-detect";
import { portalHref } from "@/lib/paths";

const DRAFT_KEY = "janark-issue-draft-v1";

type DraftState = {
  title: string;
  summary: string;
  whyItMatters: string;
  category: string;
  scope?:string;
  solution?:string;
  locationLabel: string;
  locationManual: boolean;
  mediaUrl: string;
  hashtags: string[];
  categoryTouched: boolean;
  topicsTouched: boolean;
};

const EMPTY_DRAFT: DraftState = {
  title: "",
  summary: "",
  whyItMatters: "",
  category: "",
  locationLabel: "",
  locationManual: false,
  mediaUrl: "",
  hashtags: [],
  categoryTouched: false,
  topicsTouched: false,
};

export function CreateIssueComposer() {
  const { session, sessionReady } = useHydratedSession();
  if (!sessionReady) return <DraftSessionCheck />;
  return <DraftComposer key={session?.anonId ?? "guest"} />;
}

function DraftComposer() {
  const router = useRouter();
  const { ensureAuth } = useAuth();
  const { draft, setDraft, patch, draftNote, saveDraftNow, clearDraft } =
    useCreateDraft(DRAFT_KEY, EMPTY_DRAFT);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [moreCats, setMoreCats] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading,setUploading]=useState(false);
  const [saving, setSaving] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useCivicPostTermsAccept();
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const applied = useRef({ category: "", topics: "", location: "" });



  function locate(){
    if(locating || !navigator.geolocation){window.alert("Enter the area manually.");return}
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.coords.latitude.toFixed(2)}&lon=${pos.coords.longitude.toFixed(2)}&zoom=12`,
            { headers: { Accept: "application/json" } },
          );
          if (!res.ok) throw new Error("geo");
          const data = (await res.json()) as {
            address?: { city?: string; town?: string; state?: string; suburb?: string };
          };
          const a = data.address ?? {};
          const label = [a.suburb, a.city || a.town, a.state]
            .filter(Boolean)
            .join(", ");
          if (label) patch({ locationLabel: label });
        } catch {
          window.alert("Could not look up the area. Enter it manually.");
        } finally {
          setLocating(false);
        }
      },
      ()=>{setLocating(false);window.alert("Location unavailable. Enter the area manually.")},
      { timeout: 8000, maximumAge: 600_000 },
    );
  }

  useEffect(() => {
    const text = `${draft.title}\n${draft.summary}`;
    if (text.trim().length < 8) return;
    const hints = detectIssueHints(text);
    if (
      hints.category &&
      !draft.categoryTouched &&
      applied.current.category !== hints.category
    ) {
      applied.current.category = hints.category;
      patch({ category: hints.category });
    }
    if (
      hints.location &&
      !draft.locationManual &&
      !draft.locationLabel &&
      applied.current.location !== hints.location
    ) {
      applied.current.location = hints.location;
      patch({ locationLabel: hints.location });
    }
    if (!draft.topicsTouched && hints.topics.length) {
      const key = hints.topics.join(",");
      if (applied.current.topics !== key) {
        applied.current.topics = key;
        setDraft((prev) => ({
          ...prev,
          hashtags: [...new Set([...prev.hashtags, ...hints.topics])].slice(
            0,
            12,
          ),
        }));
      }
    }
  }, [
    draft.title,
    draft.summary,
    draft.categoryTouched,
    draft.locationManual,
    draft.locationLabel,
    draft.topicsTouched,
    patch,
    setDraft,
  ]);

  const hints = useMemo(
    () => detectIssueHints(`${draft.title}\n${draft.summary}`),
    [draft.title, draft.summary],
  );

  const insights = useMemo(() => {
    if (draft.title.trim().length < 6) return [];
    const items: { label: string; value: string }[] = [];
    const cat =
      PRIMARY_CATEGORIES.find((c) => c.id === draft.category)?.label ||
      draft.category ||
      hints.category;
    if (cat) items.push({ label: "Category", value: cat });
    items.push({label:"Scope",value:draft.scope||"Local"});
    if(draft.solution)items.push({label:"Proposed solution",value:draft.solution});
    if (draft.locationLabel)
      items.push({ label: "Location", value: draft.locationLabel });
    if (draft.hashtags.length)
      items.push({
        label: "Topics",
        value: draft.hashtags.map((t) => `#${t}`).join(" "),
      });
    return items;
  }, [draft, hints.category]);

  const cats = useMemo(() => {
    const primary = PRIMARY_CATEGORIES.map((c) => ({
      id: c.id,
      label: c.label,
    }));
    if (!moreCats) return primary;
    return [
      ...primary,
      ...MORE_CATEGORIES.filter(
        (c) => !PRIMARY_CATEGORIES.some((p) => p.id === c),
      ).map((c) => ({ id: c, label: c })),
    ];
  }, [moreCats]);

  async function onPublish(e: React.FormEvent) {
    e.preventDefault();
    if (!acceptedTerms) {
      setError("Accept the Civic Posting Terms to publish.");
      return;
    }
    const title = draft.title.trim();
    if (!title) {
      setError("What’s the issue?");
      titleRef.current?.focus();
      return;
    }
    const voterKey = ensureAuth("publish this issue");
    if (!voterKey) return;
    setSaving(true);
    setError(null);
    const summary =
      draft.summary.trim() ||
      (draft.locationLabel ? `${title} · ${draft.locationLabel}` : title);
    try {
      const res = await fetch("/api/issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          category: draft.category || hints.category || "Infrastructure",
          summary: draft.solution?.trim()?summary+"\n\nProposed solution · "+draft.solution.trim():summary,
          whyItMatters: draft.whyItMatters.trim() || summary,
          currentSituation: draft.scope && draft.scope!=="Local" ? [draft.scope,draft.locationLabel].filter(Boolean).join(" · ") : draft.locationLabel
            ? `Near ${draft.locationLabel}`
            : "Citizen-raised issue.",
          pros: [],
          cons: [],
          mediaUrl: draft.mediaUrl.trim() || undefined,
          hashtags: draft.hashtags,
          voterKey,
          website: "",
          ...termsPayload(acceptedTerms),
        }),
      });
      const data = await res.json();
      if(res.ok && !data?.issue?.slug){setError("Publication could not be confirmed. Check your profile before retrying.");return}
      if (!res.ok) {
        setError(data.error ?? "Could not publish");
        return;
      }
      clearDraft();
      router.push(portalHref(`/issues/${data.issue.slug}`));
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <CivicPostComposer data={{uploading,type:"Issue",title:draft.title,body:draft.summary,hashtags:draft.hashtags,mediaUrl:draft.mediaUrl,update:text=>patch({summary:text}),discard:()=>{clearDraft();window.location.reload()}}}
      intent="What's the issue?"
      support="A broader civic problem — lasting, community-driven. For something happening right now, file a Report."
      backHref={portalHref("/issues")}
      backLabel="Issues"
      error={error}
      onSubmit={onPublish}
      preview={
        <>
          <p className="font-display text-xl text-navy">{draft.title.trim()}</p>

        </>
      }
      hasPreviewContent={draft.title.trim().length > 3}
      insights={insights}
      acceptedTerms={acceptedTerms}
      onAcceptedChange={setAcceptedTerms}
      termsId="issue-terms"
      draftNote={draftNote}
      onSaveDraft={saveDraftNow}
      publishLabel="Publish issue"
      publishing={saving}
      canPublish={acceptedTerms && Boolean(draft.title.trim())}
    >
      <label htmlFor="post-title">Title * · {draft.title.length} characters</label>
      <textarea id="post-title"
        ref={titleRef}
        required
        rows={2}
        value={draft.title}
        onChange={(e) => patch({ title: e.target.value })}
        placeholder="Broken streetlights on MG Road"
        className={createTitleClass}
      />

      <CreateSpacer size="sm" />

      <label htmlFor="post-body">Description · {draft.summary.length} characters</label>
      <Editor composer id="post-body"
        rows={3}
        value={draft.summary}
        onChange={(e) => patch({ summary: e.target.value })}
        placeholder="Why does it matter? (optional)"
        className={createBodyClass}
      />

      <CreateSpacer />

      {!photoOpen && !draft.mediaUrl.trim() ? (
        <button
          type="button"
          onClick={() => setPhotoOpen(true)}
          className="inline-flex items-center gap-2 text-sm text-muted hover:text-navy"
        >
          <IconPlus className="h-4 w-4" />
          Photo
        </button>
      ) : (
        <MediaAttach onUploading={setUploading}
          value={draft.mediaUrl}
          onChange={(url) => {
            patch({ mediaUrl: url });
            if (!url) setPhotoOpen(false);
          }}
          collapsed={false}
          label="Photo"
        />
      )}

      <CreateSpacer />

      <div className="mt-5 space-y-5">
        <div>
          <p className="text-sm text-navy">Category</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {cats.map((c) => (
              <button
                key={c.id + c.label} aria-pressed={draft.category===c.id}
                type="button"
                onClick={() =>
                  patch({
                    category: draft.category === c.id ? "" : c.id,
                    categoryTouched: true,
                  })
                }
                className={`rounded-full px-3 py-1.5 text-sm ${
                  draft.category === c.id
                    ? "bg-chrome text-on-chrome"
                    : "bg-sand/50 text-navy hover:bg-sand"
                }`}
              >
                {c.label}
              </button>
            ))}
            {!moreCats ? (
              <button
                type="button"
                onClick={() => setMoreCats(true)}
                className="rounded-full px-3 py-1.5 text-sm text-muted"
              >
                More
              </button>
            ) : null}
          </div>
        </div>

        <label>Geographic scope
          <select disabled={locating} value={draft.scope||"Local"} onChange={e=>patch({scope:e.target.value,locationLabel:"",locationManual:true})}>
            {["Local","City","District","State","National"].map(x=><option key={x}>{x}</option>)}
          </select>
        </label>
        {draft.scope!=="National" && <div><label className="block">
          <span className="inline-flex items-center gap-1.5 text-sm text-navy">
            <IconMapPin className="h-3.5 w-3.5 text-muted" />
            Location
          </span>
          <input
            disabled={locating} value={draft.locationLabel}
            onChange={(e) =>
              patch({ locationLabel: e.target.value, locationManual: true })
            }
            placeholder="Neighbourhood, city…"
            className={createQuietInputClass}
          />
        </label><p className="text-xs text-muted"><button type="button" className="py-3 font-semibold text-link" disabled={locating} onClick={locate}>{locating?"Finding area…":"Use device location"}</button> · Sends rounded coordinates to OpenStreetMap to suggest an area.</p></div>}
        <label>Proposed solution (optional)
          <textarea rows={2} value={draft.solution||""} onChange={e=>patch({solution:e.target.value})}/>
        </label>

        <HashtagInput value={draft.hashtags} onChange={hashtags=>patch({hashtags,topicsTouched:true})}/>
      </div>
    </CivicPostComposer>
  );
}
