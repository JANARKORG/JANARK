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
import { portalHref } from "@/lib/paths";
import {
  MORE_REPORT_CATEGORIES,
  REPORT_CATEGORIES,
  categoryToApiType,
  detectReportHints,
  placeFromGeocode,
  resolvePlace,
  type PlaceHierarchy,
  type ReportPriority,
} from "@/lib/report-detect";

const DRAFT_KEY = "janark-report-draft-v1";

type DraftState = {
  title: string;
  body: string;
  categoryId: string;
  priority: ReportPriority;
  placeLabel: string;
  scope?: "city"|"district"|"state";
  audience: "area" | "everyone";
  mediaUrl: string;
  hashtags: string[];
  categoryTouched: boolean;
  priorityTouched: boolean;
  topicsTouched: boolean;
  placeManual: boolean;
};

const EMPTY_DRAFT: DraftState = {
  title: "",
  body: "",
  categoryId: "",
  priority: "medium",
  placeLabel: "",
  audience: "area",
  mediaUrl: "",
  hashtags: [],
  categoryTouched: false,
  priorityTouched: false,
  topicsTouched: false,
  placeManual: false,
};

export function CreateReportComposer() {
  const { session, sessionReady } = useHydratedSession();
  if (!sessionReady) return <DraftSessionCheck />;
  return <DraftComposer key={session?.anonId ?? "guest"} />;
}

function DraftComposer() {
  const router = useRouter();
  const { ensureAuth, session } = useAuth();
  const { storageKey, draft, setDraft, patch, draftNote, saveDraftNow, clearDraft } =
    useCreateDraft(DRAFT_KEY, EMPTY_DRAFT);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [moreCats, setMoreCats] = useState(false);
  const [locating, setLocating] = useState(false);
  const [place, setPlace] = useState<PlaceHierarchy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading,setUploading]=useState(false);
  const [saving, setSaving] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useCivicPostTermsAccept();
  const [unconfirmed,setUnconfirmed]=useState(false);
  const pendingId = useRef<string | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const applied = useRef({ category: "", priority: "", topics: "", place: "" });

  const slot = storageKey + ":pending";
  const [recovered, setRecovered] = useState<{ reportId: string; removed: boolean } | null>(null);
  const [checking, setChecking] = useState(true);
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    const controller = new AbortController();
    async function recover() {
      try {
        if (!session?.anonId) return;
        const key = sessionStorage.getItem(slot);
        if (!key) return;
        pendingId.current = key;setUnconfirmed(true);
        const res = await fetch("/api/reports", {
          headers: { "Idempotency-Key": key }, cache: "no-store", signal: controller.signal,
        });
        if (res.status === 404) return;
        if (!res.ok) throw new Error();
        const receipt = await res.json();
        if (!controller.signal.aborted) setRecovered(receipt);
      } catch {
        if (!controller.signal.aborted) setError("Could not check the receipt. A retry will reuse the pending request.");
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }
    void recover();
    return () => { active.current = false; controller.abort(); };
  }, [slot, session?.anonId]);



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
          const data = (await res.json()) as { address?: Record<string, string> };
          const a = data.address ?? {};
          const resolved = placeFromGeocode({
            suburb: a.suburb,
            neighbourhood: a.neighbourhood || a.residential,
            city: a.city || a.city_district,
            town: a.town,
            village: a.village || a.hamlet,
            county: a.county || a.state_district,
            state: a.state,
            country: a.country,
          });
          setPlace(resolved);
          patch({ placeLabel: resolved.label });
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
    if (!draft.placeLabel.trim()) {
      setPlace(null);
      return;
    }
    setPlace(resolvePlace(draft.placeLabel));
  }, [draft.placeLabel]);

  useEffect(() => {
    const text = `${draft.title}\n${draft.body}`;
    if (text.trim().length < 8) return;
    const hints = detectReportHints(text);
    if (
      hints.categoryId &&
      !draft.categoryTouched &&
      applied.current.category !== hints.categoryId
    ) {
      applied.current.category = hints.categoryId;
      patch({ categoryId: hints.categoryId });
    }
    if (
      hints.priority &&
      !draft.priorityTouched &&
      applied.current.priority !== hints.priority
    ) {
      applied.current.priority = hints.priority;
      patch({ priority: hints.priority });
    }
    if (
      hints.place &&
      !draft.placeManual &&
      !draft.placeLabel &&
      applied.current.place !== hints.place.label
    ) {
      applied.current.place = hints.place.label;
      patch({ placeLabel: hints.place.label });
      setPlace(hints.place);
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
    draft.body,
    draft.categoryTouched,
    draft.priorityTouched,
    draft.placeManual,
    draft.placeLabel,
    draft.topicsTouched,
    patch,
    setDraft,
  ]);

  const hints = useMemo(
    () => detectReportHints(`${draft.title}\n${draft.body}`),
    [draft.title, draft.body],
  );

  const categories = useMemo(() => {
    const primary = [...REPORT_CATEGORIES];
    return moreCats ? [...primary, ...MORE_REPORT_CATEGORIES] : primary;
  }, [moreCats]);

  const insights = useMemo(() => {
    if (draft.title.trim().length < 6) return [];
    const items: { label: string; value: string }[] = [];
    const cat =
      categories.find((c) => c.id === draft.categoryId)?.label ||
      hints.categoryLabel;
    if (cat) items.push({ label: "Category", value: cat });
    items.push({label:"Scope",value:draft.audience==="everyone"?"National":draft.scope||"Local area"});
    if (draft.audience==="area" && draft.placeLabel)
      items.push({ label: "Location", value: draft.placeLabel });
    items.push({
      label: "Priority",
      value: draft.priority.charAt(0).toUpperCase() + draft.priority.slice(1),
    });
    if (draft.hashtags.length)
      items.push({
        label: "Topics",
        value: draft.hashtags.map((t) => `#${t}`).join(" "),
      });
    return items;
  }, [draft, categories, hints.categoryLabel]);

  async function onPublish(e: React.FormEvent) {
    e.preventDefault();
    if (!acceptedTerms) {
      setError("Accept the Civic Posting Terms to publish.");
      return;
    }
    const title = draft.title.trim();
    if (!title) {
      setError("What happened?");
      titleRef.current?.focus();
      return;
    }
    const voterKey = ensureAuth("publish this report");
    if (!voterKey || !session?.anonId || checking || saving || recovered) return;
    setSaving(true);
    setError(null);
    const categoryId = draft.categoryId || hints.categoryId || "other";
    const resolved:PlaceHierarchy|null = draft.audience==="everyone"?null:
      draft.scope?{locationLevel:draft.scope,label:draft.placeLabel.trim(),[draft.scope]:draft.placeLabel.trim(),country:"India"}:
      place ||
      (draft.placeLabel.trim() ? resolvePlace(draft.placeLabel) : null);
    const locationLevel =
      draft.audience === "everyone"
        ? "national"
        : resolved?.locationLevel || "city";
    try {
      saveDraftNow();
      try {
        pendingId.current ??= sessionStorage.getItem(slot);
      } catch { /* retain the in-memory key */ }
      pendingId.current ??= crypto.randomUUID();setUnconfirmed(true);
      try { sessionStorage.setItem(slot, pendingId.current); } catch { /* private browsing */ }
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: pendingId.current,
          expectedAnonId: session.anonId,
          type: categoryToApiType(categoryId),
          title,
          body:
            draft.body.trim() ||
            (resolved ? `${title} — near ${resolved.label}.` : title),
          locationLevel,
          village: resolved?.village,
          town: resolved?.town,
          city: resolved?.city,
          block: resolved?.block,
          district: resolved?.district,
          state: resolved?.state,
          country: resolved?.country || "India",
          mediaUrl: draft.mediaUrl.trim() || undefined,
          hashtags: [...draft.hashtags, categoryId, `priority-${draft.priority}`],
          anonymous: true,
          voterKey,
          website: "",
          ...termsPayload(acceptedTerms),
        }),
      });
      const data = await res.json();
      if(res.ok && !data?.report?.id){setError("Publication could not be confirmed. Check your profile before retrying.");return}
      if (!active.current) return;
      if (res.ok) {
        pendingId.current = null;setUnconfirmed(false);
        try { sessionStorage.removeItem(slot); } catch { /* private browsing */ }
      }
      if (!res.ok) {
        setError(data.error ?? "Could not publish");
        return;
      }
      clearDraft();
      router.push(portalHref(`/reports/${data.report.id}`));
    } catch {
      setError("Response lost. Reload to check the receipt or retry with the same request ID.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <CivicPostComposer data={{uploading,type:"Report",title:draft.title,body:draft.body,hashtags:draft.hashtags,mediaUrl:draft.mediaUrl,update:text=>patch({body:text}),discard:()=>{clearDraft();window.location.reload()},pending:checking||!!recovered||unconfirmed}}
      intent="What happened?"
      support="Something happening now — local, concrete, evidence-driven."
      backHref={portalHref("/reports")}
      backLabel="Reports"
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
      termsId="report-terms"
      draftNote={draftNote}
      onSaveDraft={saveDraftNow}
      publishLabel="Publish report"
      publishing={saving}
      canPublish={!checking && !recovered && acceptedTerms && Boolean(draft.title.trim())}
    >
      {recovered && (
        <div role="status" className="mb-4 rounded-lg border border-line p-4">
          <p>{recovered.removed ? "Your previous report was accepted and later removed." :
            "Your previous report was published. Your draft is still available below."}</p>
          {!recovered.removed && <button type="button" className="mr-4 underline"
            onClick={() => router.push(portalHref("/reports/" + recovered.reportId))}>View report</button>}
          <button type="button" className="underline" onClick={() => {
            try { sessionStorage.removeItem(slot); } catch { /* private mode */ }
            pendingId.current = null;setUnconfirmed(false);
            setRecovered(null);
          }}>Use draft for a separate report</button>
        </div>
      )}
      <label htmlFor="post-title">Title * · {draft.title.length} characters</label>
      <textarea id="post-title"
        ref={titleRef}
        required
        rows={2}
        value={draft.title}
        onChange={(e) => patch({ title: e.target.value })}
        placeholder="Water has been leaking on Church Street for two days."
        className={createTitleClass}
      />

      <CreateSpacer size="sm" />

      <label htmlFor="post-body">Description · {draft.body.length} characters</label>
      <Editor composer id="post-body"
        rows={3}
        value={draft.body}
        onChange={(e) => patch({ body: e.target.value })}
        placeholder="Tell us more (optional)"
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
          Photos or video
        </button>
      ) : (
        <MediaAttach onUploading={setUploading}
          value={draft.mediaUrl}
          onChange={(url) => {
            patch({ mediaUrl: url });
            if (!url) setPhotoOpen(false);
          }}
          collapsed={false}
          label="Photos & video"
        />
      )}

      <CreateSpacer />

      <div className="mt-5 space-y-5">
        <div>
          <p className="text-sm text-navy">Category</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id} aria-pressed={draft.categoryId===c.id}
                type="button"
                onClick={() =>
                  patch({
                    categoryId: draft.categoryId === c.id ? "" : c.id,
                    categoryTouched: true,
                  })
                }
                className={`rounded-full px-3 py-1.5 text-sm ${
                  draft.categoryId === c.id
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

        <div>
          <p className="text-sm text-navy">Priority</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["low", "medium", "high", "emergency"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => patch({ priority: p, priorityTouched: true })}
                className={`rounded-full px-3 py-1.5 text-sm capitalize ${
                  draft.priority === p
                    ? "bg-chrome text-on-chrome"
                    : "bg-sand/50 text-navy hover:bg-sand"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <label>Geographic scope
          <select disabled={locating} value={draft.scope||draft.audience} onChange={e=>{
            const v=e.target.value;
            patch({audience:v==="everyone"?"everyone":"area",scope:v==="city"||v==="district"||v==="state"?v:undefined,placeLabel:"",placeManual:true});
          }}>
            <option value="area">Local area</option><option value="city">City</option>
            <option value="district">District</option><option value="state">State or union territory</option>
            <option value="everyone">National</option>
          </select>
        </label>
        {draft.audience==="area" && <div><label className="block">
          <span className="inline-flex items-center gap-1.5 text-sm text-navy">
            <IconMapPin className="h-3.5 w-3.5 text-muted" />
            Location
          </span>
          <input
            disabled={locating} required={!!draft.scope} value={draft.placeLabel}
            onChange={(e) =>
              patch({ placeLabel: e.target.value, placeManual: true })
            }
            placeholder={draft.scope?"Enter the "+draft.scope:"Koramangala…"}
            className={createQuietInputClass}
          />
          {!draft.scope && place && (place.city || place.state) ? (
            <p className="mt-1 text-xs text-muted">
              {[place.city, place.state, place.country].filter(Boolean).join(" → ")}
            </p>
          ) : null}
        </label>{!draft.scope && <p className="text-xs text-muted"><button type="button" className="py-3 font-semibold text-link" disabled={locating} onClick={locate}>{locating?"Finding area…":"Use device location"}</button> · Sends rounded coordinates to OpenStreetMap to suggest an area.</p>}</div>}
      <HashtagInput value={draft.hashtags} onChange={hashtags=>patch({hashtags,topicsTouched:true})}/>
      </div>
    </CivicPostComposer>
  );
}
