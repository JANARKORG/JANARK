"use client";
import {HashtagInput} from "./HashtagInput";
import { CivicPostComposer } from "@/components/CivicPostComposer";

import { Editor } from "@/components/communication/Editor";
import Link from "next/link";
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
import { SearchableSelect } from "@/components/SearchableSelect";
import { useCreateDraft } from "@/components/useCreateDraft";
import { useCivicPostTermsAccept } from "@/components/useCivicPostTermsAccept";
import { termsPayload } from "@/lib/civic-post-terms";
import {
  PETITION_CATEGORIES,
  PETITION_TOPIC_CHIPS,
  searchPetitionActors,
  type PetitionActor,
} from "@/lib/petition-actors";
import {
  placeFromGeocode,
  resolvePlace,
  type PlaceHierarchy,
} from "@/lib/report-detect";
import { portalHref } from "@/lib/paths";

const DRAFT_KEY = "janark-petition-draft-v1";

type DraftState = {
  title: string;
  actorName: string;
  actorTarget: string;
  why: string;
  mediaUrl: string;
  evidenceLink: string;
  category: string;
  scope?: "city"|"district"|"state";
  audience: "area" | "everyone";
  placeLabel: string;
  placeManual: boolean;
  hashtags: string[];
  relatedIssueSlug: string;
};

const EMPTY_DRAFT: DraftState = {
  title: "",
  actorName: "",
  actorTarget: "government",
  why: "",
  mediaUrl: "",
  evidenceLink: "",
  category: "",
  audience: "area",
  placeLabel: "",
  placeManual: false,
  hashtags: [],
  relatedIssueSlug: "",
};

export function CreatePetitionComposer() {
  const { session, sessionReady } = useHydratedSession();
  if (!sessionReady) return <DraftSessionCheck />;
  return <DraftComposer key={session?.anonId ?? "guest"} />;
}

function DraftComposer() {
  const router = useRouter();
  const { ensureAuth } = useAuth();
  const { draft, patch, draftNote, saveDraftNow, clearDraft } =
    useCreateDraft(DRAFT_KEY, EMPTY_DRAFT);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [actorQuery, setActorQuery] = useState("");
  const [actorOpen, setActorOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [place, setPlace] = useState<PlaceHierarchy | null>(null);
  const [issues, setIssues] = useState<{ slug: string; title: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [uploading,setUploading]=useState(false);
  const [saving, setSaving] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useCivicPostTermsAccept();
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const actorBoxRef = useRef<HTMLDivElement>(null);



  useEffect(() => {
    fetch("/api/issues", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setIssues(d.issues ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!actorBoxRef.current?.contains(e.target as Node)) setActorOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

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
            neighbourhood: a.neighbourhood,
            city: a.city || a.city_district,
            town: a.town,
            village: a.village,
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

  const actorSuggestions = useMemo(
    () => searchPetitionActors(actorQuery || draft.actorName, 8),
    [actorQuery, draft.actorName],
  );

  function pickActor(actor: PetitionActor) {
    patch({ actorName: actor.name, actorTarget: actor.target });
    setActorQuery(actor.name);
    setActorOpen(false);
    if (actor.region && !draft.placeLabel) patch({ placeLabel: actor.region });
  }

  const insights = useMemo(() => {
    if (draft.title.trim().length < 6) return [];
    const items: { label: string; value: string }[] = [];
    if (draft.actorName || actorQuery)
      items.push({
        label: "Target",
        value: draft.actorName || actorQuery,
      });
    items.push({label:"Scope",value:draft.audience==="everyone"?"National":draft.scope||"Local area"});
    if (draft.audience==="area" && draft.placeLabel)
      items.push({ label: "Location", value: draft.placeLabel });
    if (draft.category) items.push({ label: "Category", value: draft.category });
    if (draft.hashtags.length)
      items.push({
        label: "Topics",
        value: draft.hashtags.map((t) => `#${t}`).join(" "),
      });
    items.push({ label: "Supporters", value: "0 so far" });
    return items;
  }, [draft, actorQuery]);

  async function onPublish(e: React.FormEvent) {
    e.preventDefault();
    if (!acceptedTerms) {
      setError("Accept the Civic Posting Terms to launch.");
      return;
    }
    const title = draft.title.trim();
    if (!title) {
      setError("What change are you asking for?");
      titleRef.current?.focus();
      return;
    }
    const actorName = draft.actorName.trim() || actorQuery.trim();
    if (!actorName) {
      setError("Who should act?");
      setActorOpen(true);
      return;
    }
    const voterKey = ensureAuth("launch this petition");
    if (!voterKey) return;
    setSaving(true);
    setError(null);
    const resolved:PlaceHierarchy|null = draft.audience==="everyone"?null:
      draft.scope?{locationLevel:draft.scope,label:draft.placeLabel.trim(),[draft.scope]:draft.placeLabel.trim(),country:"India"}:
      place ||
      (draft.placeLabel.trim() ? resolvePlace(draft.placeLabel) : null);
    const why =
      draft.why.trim() || `Citizens ask ${actorName} to act: ${title}`;
    try {
      const res = await fetch("/api/demands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          ask: title,
          body: draft.evidenceLink.trim()
            ? `${why}\n\nEvidence: ${draft.evidenceLink.trim()}`
            : why,
          target: draft.actorTarget || "government",
          targetDetail: actorName,
          category: draft.category || undefined,
          locationLevel:
            draft.audience === "everyone"
              ? "national"
              : resolved?.locationLevel || "city",
          village: resolved?.village,
          town: resolved?.town,
          city: resolved?.city,
          district: resolved?.district,
          state: resolved?.state,
          country: resolved?.country || "India",
          mediaUrl: draft.mediaUrl.trim() || undefined,
          hashtags: draft.hashtags,
          anonymous: true,
          voterKey,
          website: "",
          ...termsPayload(acceptedTerms),
        }),
      });
      const data = await res.json();
      if(res.ok && !data?.demand?.id){setError("Publication could not be confirmed. Check your profile before retrying.");return}
      if (!res.ok) {
        setError(data.error ?? "Could not launch");
        return;
      }
      clearDraft();
      router.push(portalHref(`/petitions/${data.demand.id}`));
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <CivicPostComposer data={{uploading,type:"Petition",title:draft.title,body:draft.why,hashtags:draft.hashtags,mediaUrl:draft.mediaUrl,update:text=>patch({why:text}),discard:()=>{clearDraft();window.location.reload()}}}
      intent="What change are you asking for?"
      support="Ask for a specific action from the people or organization that can make it happen."
      backHref={portalHref("/petitions")}
      backLabel="Petitions"
      error={error}
      onSubmit={onPublish}
      preview={
        <>
          <p className="font-display text-xl text-navy">{draft.title.trim()}</p>
          <p className="mt-4 text-sm text-muted">
            Target ·{" "}
            <span className="text-navy">{draft.actorName || actorQuery || "—"}</span>
          </p>
          <p className="mt-1 text-sm text-muted">{draft.evidenceLink}</p>
        </>
      }
      hasPreviewContent={draft.title.trim().length > 3}
      insights={insights}
      acceptedTerms={acceptedTerms}
      onAcceptedChange={setAcceptedTerms}
      termsId="petition-terms"
      draftNote={draftNote}
      onSaveDraft={saveDraftNow}
      publishLabel="Launch petition"
      publishing={saving}
      canPublish={
        acceptedTerms &&
        Boolean(draft.title.trim()) &&
        Boolean(draft.actorName.trim() || actorQuery.trim())
      }
    >
      <label htmlFor="post-title">Title * · {draft.title.length} characters</label>
      <textarea id="post-title"
        ref={titleRef}
        required
        rows={2}
        value={draft.title}
        onChange={(e) => patch({ title: e.target.value })}
        placeholder="Fix street lighting on Ring Road"
        className={createTitleClass}
      />

      <CreateSpacer size="sm" />

      <div ref={actorBoxRef} className="relative">
        <label htmlFor="actor">Who should act? *</label><input id="actor"
          value={actorQuery || draft.actorName}
          onChange={(e) => {
            setActorQuery(e.target.value);
            patch({ actorName: e.target.value, actorTarget: "institution" });
            setActorOpen(true);
          }}
          onFocus={() => setActorOpen(true)}
          placeholder="Who should act? Search BBMP, BESCOM…"
          className={createBodyClass}
          autoComplete="off"
        />
        {actorOpen ? (
          <ul className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-line/80 bg-cream py-1 shadow-lg">
            {actorSuggestions.map((a) => (
              <li key={a.name}>
                <button
                  type="button"
                  className="flex w-full flex-col px-3 py-2 text-left hover:bg-sand/50"
                  onClick={() => pickActor(a)}
                >
                  <span className="text-sm text-navy">{a.name}</span>
                  {a.region ? (
                    <span className="text-[11px] text-muted">{a.region}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <CreateSpacer size="sm" />

      <label htmlFor="post-body">Description · {draft.why.length} characters</label>
      <Editor composer id="post-body"
        rows={3}
        value={draft.why}
        onChange={(e) => patch({ why: e.target.value })}
        placeholder="Why should this happen? (optional)"
        className={createBodyClass}
      />

      <CreateSpacer />

      {!evidenceOpen && !draft.mediaUrl.trim() && !draft.evidenceLink.trim() ? (
        <button
          type="button"
          onClick={() => setEvidenceOpen(true)}
          className="inline-flex items-center gap-2 text-sm text-muted hover:text-navy"
        >
          <IconPlus className="h-4 w-4" />
          Evidence
        </button>
      ) : (
        <div className="space-y-3">
          <MediaAttach onUploading={setUploading}
            value={draft.mediaUrl}
            onChange={(url) => {
              patch({ mediaUrl: url });
              if (!url && !draft.evidenceLink) setEvidenceOpen(false);
            }}
            collapsed={false}
            label="Evidence"
          />
          <input
            type="url"
            value={draft.evidenceLink}
            onChange={(e) => patch({ evidenceLink: e.target.value })}
            placeholder="Or paste a link"
            className={createQuietInputClass}
          />
        </div>
      )}

      <CreateSpacer />

      <div className="flex flex-wrap gap-2">
        {PETITION_TOPIC_CHIPS.map((tag) => {
          const on = draft.hashtags.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() =>
                patch({
                  hashtags: on
                    ? draft.hashtags.filter((t) => t !== tag)
                    : [...draft.hashtags, tag].slice(0, 12),
                })
              }
              className={`rounded-full px-3 py-1.5 text-sm capitalize ${
                on ? "bg-chrome text-on-chrome" : "bg-sand/50 text-navy hover:bg-sand"
              }`}
            >
              {tag}
            </button>
          );
        })}
      </div>

      <CreateSpacer />

      <div className="mt-5 space-y-5">
        <div className="flex flex-wrap gap-2">
          {PETITION_CATEGORIES.map((c) => (
            <button
              key={c} aria-pressed={draft.category===c}
              type="button"
              onClick={() => patch({ category: draft.category === c ? "" : c })}
              className={`rounded-full px-3 py-1.5 text-sm ${
                draft.category === c
                  ? "bg-chrome text-on-chrome"
                  : "bg-sand/50 text-navy hover:bg-sand"
              }`}
            >
              {c}
            </button>
          ))}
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
            placeholder="Bengaluru…"
            className={createQuietInputClass}
          />
        </label>{!draft.scope && <p className="text-xs text-muted"><button type="button" className="py-3 font-semibold text-link" disabled={locating} onClick={locate}>{locating?"Finding area…":"Use device location"}</button> · Sends rounded coordinates to OpenStreetMap to suggest an area.</p>}</div>}

        <label className="block">
          <span className="text-sm text-navy">Related issue</span>
          <SearchableSelect
            value={draft.relatedIssueSlug}
            onChange={(v) => patch({ relatedIssueSlug: v })}
            options={issues.map((i) => ({ value: i.slug, label: i.title }))}
            emptyLabel="None"
            searchPlaceholder="Search issues…"
            searchable
            aria-label="Related issue"
          />
          {issues.length === 0 ? (
            <p className="mt-2 text-xs text-muted">
              <Link href={portalHref("/issues/new")} className="text-link hover:underline">
                Raise an issue
              </Link>
            </p>
          ) : null}
        </label>
      <HashtagInput value={draft.hashtags} onChange={hashtags=>patch({hashtags})}/>
      </div>
    </CivicPostComposer>
  );
}
