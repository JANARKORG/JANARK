"use client";

import { Editor, RichText } from "@/components/communication/Editor";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth, useHydratedSession } from "@/components/AuthModal";
import { Avatar } from "./ProfileAvatar";
import { AuthorLink } from "@/components/AuthorLink";
import { MediaAttach } from "@/components/MediaAttach";
import { MediaViewer } from "@/components/MediaViewer";
import { ReportButton } from "@/components/ReportButton";
import { PostTermsAccept } from "@/components/PostTermsAccept";
import { useCivicPostTermsAccept } from "@/components/useCivicPostTermsAccept";
import type { EngageTarget } from "@/lib/engage";
import type { MediaType } from "@/lib/media";
import { termsPayload } from "@/lib/civic-post-terms";
import {
  IconChat,
  IconDown,
  IconReply,
  IconUp,
  IconUser,
} from "@/components/Icons";

type Comment = {
  id: string;
  body: string;
  authorLabel: string;
  avatarId?: string;
  authorAnonId: string | null;
  upvotes: number;
  downvotes: number;
  score: number;
  myVote: number | null;
  isMine?: boolean;
  createdAt: string;
  parentId: string | null;
  mediaUrl?: string | null;
  mediaType?: string | null;
  replies: Comment[];
};

type Props = {
  targetType: Exclude<EngageTarget, "comment">;
  targetId: string;
  detail?: boolean;
  onCountChange?: (topLevelCount: number) => void;
};

function countTopLevel(comments: Comment[]) {
  return comments.length;
}

function countReplies(items: Comment[]): number {
  return items.reduce((total, item) =>
    total + (item.replies?.length ? item.replies.length + countReplies(item.replies) : 0), 0);
}

export function CommentThread(props: Props) {
  const { session, sessionReady } = useHydratedSession();
  const viewer = sessionReady ? session?.anonId ?? null : null;
  // Preserve a guest's draft when login succeeds. Leaving an authenticated
  // identity discards its private editor state and isolates late responses.
  const [scope, setScope] = useState({ viewer, revision: 0 });
  if (scope.viewer !== viewer) {
    setScope({ viewer, revision: scope.revision + (scope.viewer ? 1 : 0) });
  }
  return <Thread key={JSON.stringify([props.targetType, props.targetId, scope.revision])}
    {...props} viewer={viewer} />;
}

function Thread({
  targetType,
  targetId,
  detail = false,
  onCountChange,
  viewer,
}: Props & { viewer: string | null }) {
  const { ensureAuth } = useAuth();
  const [readState, setReadState] = useState<"loading" | "ready" | "failed">("loading");
  const [comments, setComments] = useState<Comment[]>([]);
  const [draft, setDraft] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [replyMedia, setReplyMedia] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [editMedia, setEditMedia] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useCivicPostTermsAccept();

  const [sort, setSort] = useState("Newest");
  const [limit, setLimit] = useState(10);
  const [feedbackId, setFeedbackId] = useState<string | null>(null);
  const [success, setSuccess] = useState("");
  const [voting, setVoting] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(0);
  const [posting, setPosting] = useState<string | null>(null);
  const pending = useRef<AbortController | null>(null);
  const load = useCallback(() => {
    setReadState("loading");
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const qs = new URLSearchParams({ targetType, targetId });
    return fetch("/api/comments?" + qs, {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    }).then(async (res) => {
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (!Array.isArray(data?.comments)) throw new Error();
      const list = data.comments as Comment[];
      setComments(list);
      setReadState("ready");
      onCountChange?.(countTopLevel(list));
    }).catch(() => {
      if (controller.signal.aborted) return;
      setComments([]);
      setReadState("failed");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetType, targetId]);

  useEffect(() => {
    const refresh = () => { void load(); };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      pending.current?.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [load, viewer]);

  async function submit(
    body: string,
    parentId: string | null,
    media?: string,
  ) {
    setFeedbackId(parentId);
    setError(null);
    setSuccess("");
    if (!acceptedTerms) {
      setError("Accept the Civic Posting Terms & Conditions to comment.");
      return;
    }
    const voterKey = ensureAuth(
      parentId ? "reply anonymously" : "comment anonymously",
    );
    if (!voterKey) return;
    const mediaLink = (media ?? "").trim();
    if (body.trim().length < 2 && !mediaLink) {
      setError("Write a short comment or add a GIF");
      return;
    }
    setBusy(true);
    setPosting(parentId ?? "root");
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          targetId,
          body: body.trim(),
          mediaUrl: mediaLink || undefined,
          parentId,
          website: "",
          ...termsPayload(acceptedTerms),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not post");
        return;
      }
      if (!Array.isArray(data?.comments)) throw new Error();
      const list = data.comments as Comment[];
      pending.current?.abort();
      setReadState("ready");
      setComments(list);
      onCountChange?.(countTopLevel(list));
      setSuccess(parentId ? "Reply posted." : "Comment posted.");
      if (parentId) {
        setReplyTo(null);
        setReplyDraft("");
        setReplyMedia("");
      } else {
        setSubmitted(n => n + 1);
        setSort("Newest");
        setDraft("");
        setMediaUrl("");
      }
    } catch {
      setError("Could not confirm posting. Refresh the thread before retrying.");
    } finally {
      setPosting(null);
      setBusy(false);
    }
  }

  async function voteComment(id: string, choice: "upvote" | "downvote") {
    const voterKey = ensureAuth("vote on this comment");
    if (!voterKey) return;
    if (voting) return;
    setFeedbackId(id);
    setVoting(id);
    setSuccess("");
    setError(null);
    try {
      const res = await fetch("/api/engage", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: "comment",
          targetId: id,
          choice,
          website: "",
        }),
      });
      if (!res.ok) throw new Error();
      await load();
    } catch {
      setError("Could not update your vote. Try again.");
    } finally {
      setVoting(null);
    }
  }

  async function saveEdit(id: string) {
    const voterKey = ensureAuth("edit your comment");
    if (!voterKey) return;
    setFeedbackId(id);
    setSuccess("");
    if (editDraft.trim().length < 2 && !editMedia.trim()) {
      setError("Write a short comment or add a GIF");
      return;
    }
    setBusy(true);
    setSuccess("");
    setError(null);
    try {
      const res = await fetch(`/api/comments/${id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: editDraft.trim(),
          // Always send string so clearing a GIF actually clears media
          mediaUrl: editMedia.trim(),
          website: "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not save");
        return;
      }
      if (!Array.isArray(data?.comments)) throw new Error();
      const list = data.comments as Comment[];
      pending.current?.abort();
      setReadState("ready");
      setComments(list);
      onCountChange?.(countTopLevel(list));
      setEditingId(null);
      setSuccess("Changes saved.");
    } catch {
      setError("Could not confirm your edit. Refresh before retrying.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteComment(id: string) {
    if (!window.confirm("Delete this comment? Replies will be removed too.")) {
      return;
    }
    const voterKey = ensureAuth("delete your comment");
    if (!voterKey) return;
    setFeedbackId(null);
    setBusy(true);
    setSuccess("");
    setError(null);
    try {
      const res = await fetch(`/api/comments/${id}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ website: "" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not delete");
        return;
      }
      if (!Array.isArray(data?.comments)) throw new Error();
      const list = data.comments as Comment[];
      pending.current?.abort();
      setReadState("ready");
      setComments(list);
      onCountChange?.(countTopLevel(list));
      if (editingId === id) setEditingId(null);
      setSuccess("Comment deleted.");
    } catch {
      setError("Could not confirm deletion. Refresh before retrying.");
    } finally {
      setBusy(false);
    }
  }

  const replies = countReplies(comments);
  const ordered = [...comments].sort((a, b) => {
    const newest = b.createdAt.localeCompare(a.createdAt);
    if (sort === "Most Relevant") return b.score - a.score || newest;
    return sort === "Oldest" ? -newest : newest;
  });
  const feedback = (
    <>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      <p role="status" className="mt-2 text-sm font-medium text-success empty:hidden">{success}</p>
    </>
  );
  const actions = {
    feedback, feedbackId, busy, voting, posting, acceptedTerms, setAcceptedTerms, replyTo, replyDraft, replyMedia,
    editingId, editDraft, editMedia, sessionAnonId: viewer,
    voteComment, saveEdit, deleteComment, setReplyDraft, setReplyMedia, setEditDraft, setEditMedia,
    startReply(id: string | null) {
      setReplyTo(id);
      setReplyDraft("");
      setReplyMedia("");
      setError(null);
      setSuccess("");
    },
    startEdit(item: Comment | null) {
      setEditingId(item?.id ?? null);
      setEditDraft(item?.body ?? "");
      setEditMedia(item?.mediaUrl ?? "");
      setError(null);
      setSuccess("");
    },
    sendReply(id: string) { void submit(replyDraft, id, replyMedia); },
  };

  return (
    <section aria-label="Comments" className={detail ? "pt-5" : "mt-4 border-t border-line pt-4"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-baseline gap-2 font-display text-2xl font-semibold tracking-tight text-navy">
          Comments
          {(readState === "ready" || comments.length > 0) && (
            <span className="font-sans text-sm font-medium tabular-nums text-muted">
              {comments.length}{replies > 0 && <span className="ml-2 text-xs font-normal">· {replies} {replies === 1 ? "reply" : "replies"}</span>}
            </span>
          )}
        </h2>
        {comments.length > 1 && (
          <select aria-label="Sort comments" value={sort}
            className="min-h-10 cursor-pointer rounded-lg bg-navy/5 px-2 text-xs font-medium text-navy"
            onChange={e => { setSort(e.target.value); setLimit(10); }}>
            <option>Most Relevant</option>
            <option>Newest</option>
            <option>Oldest</option>
          </select>
        )}
      </div>
      <p className="mb-3 mt-1 text-xs leading-relaxed text-muted">
        {viewer ? <>Posting as <strong className="text-navy">{viewer}</strong>.</> : "Comments show your public ID."} Your phone number stays private.
      </p>
      <Composer key={submitted} mode="comment" value={draft} setValue={setDraft} media={mediaUrl} setMedia={setMediaUrl}
        busy={busy} sending={posting === "root"} accepted={acceptedTerms} accept={setAcceptedTerms}
        send={() => void submit(draft, null, mediaUrl)} />
      {!feedbackId && feedback}
      {readState === "loading" && !comments.length && (
        <div role="status" className="space-y-4 py-5 motion-safe:animate-pulse">
          <span className="sr-only">Loading comments…</span>
          {[1, 2].map(i => <div key={i} aria-hidden className="flex gap-3">
            <div className="size-9 rounded-full bg-navy/10" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-1/3 rounded bg-navy/10" />
              <div className="h-4 w-4/5 rounded bg-navy/5" />
            </div>
          </div>)}
        </div>
      )}
      {readState === "failed" && (
        <p role="alert" className="py-4 text-sm text-muted">Comments temporarily unavailable.{" "}
          <button type="button" className="underline" onClick={() => void load()}>Retry</button>
        </p>
      )}
      {readState === "ready" && !comments.length && (
        <div className="mt-3 flex items-center gap-3 rounded-lg bg-cream px-4 py-3">
          <IconChat className="size-6 shrink-0 text-link" />
          <div>
            <p className="text-sm font-semibold text-navy">No comments yet</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">Start the conversation with a question or a local observation.</p>
          </div>
        </div>
      )}
      <ul className="mt-2 divide-y divide-line/80" aria-busy={readState === "loading"}>
        {ordered.slice(0, limit).map(comment => (
          <CommentItem key={comment.id} comment={comment} depth={0} actions={actions} />
        ))}
      </ul>
      {ordered.length > limit && (
        <button type="button" onClick={() => setLimit(n => n + 10)}
          className="min-h-11 w-full rounded-lg bg-navy/5 text-sm font-semibold text-navy hover:bg-amber/15">
          Show more comments ({ordered.length - limit} remaining)
        </button>
      )}
    </section>
  );
}

type EditorProps = {
  mode: "comment" | "reply" | "edit";
  value: string;
  setValue: (text: string) => void;
  media: string;
  setMedia: (url: string) => void;
  busy: boolean;
  sending: boolean;
  send: () => void;
  cancel?: () => void;
  accepted: boolean;
  accept: (value: boolean) => void;
  author?: string;
};

function Composer({ mode, value, setValue, media, setMedia, busy, sending, send, cancel, accepted, accept, author }: EditorProps) {
  const [uploading, setUploading] = useState(false);
  const label = mode === "comment" ? "Add a comment" : mode === "edit" ? "Edit comment" : "Reply to " + author;
  const canSend = !busy && !uploading && (mode === "edit" || accepted);
  return (
    <form data-comment-composer={mode} className="min-w-0 rounded-xl border border-line bg-white px-3 py-2 transition-colors focus-within:border-amber focus-within:ring-2 focus-within:ring-amber/20"
      onSubmit={event => {
        event.preventDefault();
        if (canSend) send();
      }}>
      <Editor aria-label={label} placeholder={label + "…"} rows={mode === "edit" ? 2 : 1}
        autoFocus={mode !== "comment"} disabled={sending}
        value={value} onChange={e => setValue(e.target.value)}
        className="block max-h-48 min-h-10 w-full resize-y bg-transparent py-2 text-base leading-6 text-foreground outline-none placeholder:text-muted [field-sizing:content]" />
      <div className="flex flex-wrap items-center justify-between gap-1">
        <MediaAttach value={media} onChange={setMedia} gifOnly onUploading={setUploading}
          className="min-w-0 max-w-full has-[input]:w-full [&>button]:min-h-10 [&>button]:rounded-lg [&>button]:px-2 [&>button]:text-xs [&>button]:font-semibold [&>button:hover]:bg-navy/5 [&_input]:rounded-md" />
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
          {cancel && <button type="button" onClick={cancel} disabled={busy} className="min-h-10 px-2 text-xs font-medium text-muted hover:text-navy">Cancel</button>}
          <button type="submit" disabled={!canSend}
            className="min-h-10 rounded-full bg-chrome px-4 py-2 text-[13px] font-semibold text-on-chrome transition-colors hover:bg-chrome-mid disabled:cursor-not-allowed disabled:bg-navy/10 disabled:text-muted">
            {uploading ? "Uploading…" : sending ? (mode === "edit" ? "Saving…" : "Posting…")
              : mode === "edit" ? "Save" : mode === "reply" ? "Post reply" : "Post Comment"}
          </button>
        </div>
      </div>
      {mode !== "edit" && (
        <PostTermsAccept accepted={accepted} onAcceptedChange={accept} compact concise
          className="mt-1.5 border-t border-line/70 pt-1.5" />
      )}
    </form>
  );
}

type Actions = {
  feedback: React.ReactNode; feedbackId: string | null;
  sessionAnonId?: string | null;
  replyTo: string | null; replyDraft: string; replyMedia: string;
  editingId: string | null; editDraft: string; editMedia: string;
  busy: boolean; posting: string | null; voting: string | null;
  acceptedTerms: boolean;
  setAcceptedTerms: EditorProps["accept"];
  setReplyDraft: EditorProps["setValue"]; setEditDraft: EditorProps["setValue"];
  setReplyMedia: EditorProps["setMedia"]; setEditMedia: EditorProps["setMedia"];
  startReply: (id: string | null) => void;
  startEdit: (item: Comment | null) => void;
  sendReply: (id: string) => void;
  voteComment: (id: string, choice: "upvote" | "downvote") => void;
  deleteComment: (id: string) => void;
  saveEdit: (id: string) => void;
};

function CommentMenu({ item, actions, reply }: { item: Comment; actions: Actions; reply: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const node = menu.current;
      if (node && !node.contains(event.target as Node)) node.open = false;
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const mine = item.isMine === true || Boolean(actions.sessionAnonId && item.authorAnonId &&
    actions.sessionAnonId.toLowerCase() === item.authorAnonId.toLowerCase());
  function close() {
    if (menu.current) {
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus({ preventScroll: true });
    }
  }
  return (
    <details ref={menu} className="relative ml-auto shrink-0"
      onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}
      onToggle={e => setOpen(e.currentTarget.open)}
      onKeyDown={e => { if (e.key === "Escape") close(); }}>
      <summary aria-label={reply ? "Reply options" : "Comment options"}
        className="grid size-10 cursor-pointer list-none place-items-center rounded-full text-navy hover:bg-navy/5 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="pb-1 text-base font-bold tracking-widest">•••</span>
      </summary>
      <div className="absolute right-0 top-full z-20 w-36 rounded-lg border border-line bg-white p-1 text-sm shadow-md">
        {mine && actions.editingId !== item.id && (
          <>
            <button type="button" className="block min-h-10 w-full rounded px-3 text-left hover:bg-cream" disabled={actions.busy}
              onClick={() => { close(); actions.startEdit(item); }}>Edit</button>
            <button type="button" className="block min-h-10 w-full rounded px-3 text-left text-danger hover:bg-cream" disabled={actions.busy}
              onClick={() => { close(); actions.deleteComment(item.id); }}>Delete</button>
          </>
        )}
        <div onClick={e => { if (e.currentTarget.contains(e.target as Node)) close(); }}>
          <ReportButton targetType="comment" targetId={item.id} label={reply ? "this reply" : "this comment"}
            showLabel className="min-h-10 w-full justify-start gap-2 rounded px-3 hover:bg-cream [&>span]:inline" />
        </div>
      </div>
    </details>
  );
}

function CommentItem({ comment, depth, actions }: { comment: Comment; depth: number; actions: Actions }) {
  const { id, authorAnonId } = comment;
  const editing = actions.editingId === id;
  const replying = actions.replyTo === id;
  const editor = { accepted: actions.acceptedTerms, accept: actions.setAcceptedTerms, busy: actions.busy };
  return (
    <li className={depth ? "relative py-2 before:absolute before:left-0 before:top-7 before:h-px before:w-2 before:bg-line" : "py-3"}>
      <div className={depth ? "pl-2 sm:pl-3" : ""}>
        <div className="flex items-center gap-2">
          {authorAnonId ? <Avatar person={{ anonId: authorAnonId, avatarId: comment.avatarId }} size={depth ? 36 : 40} />
            : <IconUser className="size-9 shrink-0 text-muted" />}
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <AuthorLink anonId={authorAnonId} label={authorAnonId || comment.authorLabel}
              className="text-sm font-semibold text-navy hover:underline [overflow-wrap:anywhere]" />
            <time dateTime={comment.createdAt} title={new Date(comment.createdAt).toLocaleString("en-IN")}
              className="text-xs text-muted">{new Date(comment.createdAt).toLocaleString("en-IN", {
                day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
              })}</time>
          </div>
          <CommentMenu item={comment} actions={actions} reply={depth > 0} />
        </div>
        <div className={depth ? "sm:pl-11" : "sm:pl-12"}>
          {editing ? (
            <Composer {...editor} mode="edit" value={actions.editDraft} setValue={actions.setEditDraft}
              media={actions.editMedia} setMedia={actions.setEditMedia} sending={actions.busy && !actions.posting}
              send={() => actions.saveEdit(id)} cancel={() => actions.startEdit(null)} />
          ) : (
            <>
              {comment.body && <p className="whitespace-pre-wrap text-[15px] leading-6 text-foreground [overflow-wrap:anywhere]"><RichText text={comment.body}/></p>}
              {comment.mediaUrl && <div className="mt-2 max-w-sm overflow-hidden rounded-lg">
                <MediaViewer url={comment.mediaUrl} mediaType={comment.mediaType as MediaType} compact alt="Comment media" />
              </div>}
            </>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1 text-xs font-semibold text-muted">
            {(["upvote", "downvote"] as const).map(choice => {
              const up = choice === "upvote";
              const selected = comment.myVote === (up ? 1 : -1);
              const count = up ? comment.upvotes : comment.downvotes;
              return (
                <button key={choice} type="button" aria-label={`${up ? "Upvote" : "Downvote"}, ${count}`}
                  aria-pressed={selected} disabled={!!actions.voting || actions.busy}
                  onClick={() => actions.voteComment(id, choice)}
                  className={`inline-flex min-h-10 min-w-10 items-center justify-center gap-1 rounded-full px-2 tabular-nums transition-colors hover:bg-navy/5 disabled:opacity-60 ${
                    selected ? (up ? "bg-amber/25 text-link" : "bg-danger/10 text-danger") : "text-navy/75"
                  }`}>
                  {up ? <IconUp /> : <IconDown />}{count}
                </button>
              );
            })}
            {depth < 3 && <button type="button" aria-expanded={replying} disabled={actions.busy}
              onClick={() => actions.startReply(replying ? null : id)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-navy transition-colors hover:bg-navy/5">
              <IconReply />Reply
            </button>}
          </div>
          {replying && (
            <Composer {...editor} mode="reply" author={authorAnonId || comment.authorLabel}
              value={actions.replyDraft} setValue={actions.setReplyDraft} media={actions.replyMedia}
              setMedia={actions.setReplyMedia} sending={actions.posting === id}
              send={() => actions.sendReply(id)} cancel={() => actions.startReply(null)} />
          )}
          {actions.feedbackId === id && actions.feedback}
        </div>
        {comment.replies?.length > 0 && (
          <ul className="ml-2 border-l border-line sm:ml-5">
            {comment.replies.map(child => <CommentItem key={child.id} comment={child} depth={depth + 1} actions={actions} />)}
          </ul>
        )}
      </div>
    </li>
  );
}
