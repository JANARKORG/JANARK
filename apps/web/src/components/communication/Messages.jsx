"use client";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import {
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
} from "react";
import {
  Ellipsis,
  Minus,
  X,
  SquarePen,
  ArrowLeft,
  Search,
  MessagesSquare,
  MessageCircle,
  ArrowUpRight,
} from "lucide-react";
import { useAuth } from "../AuthModal";
import { Avatar } from "../ProfileAvatar";
import { portalHref } from "@/lib/paths";
import { Editor, Inline, request } from "./Editor";
import { useData } from "./useData";
import "./messages.css";
const path = (id = "") => portalHref("/messages" + (id ? "/" + id : ""));
const profile = (id) => portalHref("/u/" + id);
const desktop = "(min-width:1024px)";
function Write({ peer, thread, done }) {
  const { session } = useAuth();
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const retry = useRef("");
  const busy = useRef(false);
  return (
    <form
      className="dm-write"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy.current || !text.trim()) return;
        busy.current = true;
        setStatus("Sending…");
        retry.current ||= crypto.randomUUID();
        try {
          const result = await request({
            op: "send",
            peer,
            text,
            retry: retry.current,
            thread,
            expected: session?.anonId,
          });
          setText("");
          retry.current = "";
          setStatus("Sent");
          done(result.thread);
          window.dispatchEvent(new Event("janark-refresh"));
        } catch (err) {
          setStatus("Failed · " + err.message);
        } finally {
          busy.current = false;
        }
      }}
    >
      <Editor
        aria-label="Message"
        autoComplete="off"
        className="w-full resize-y p-2"
        rows={2}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            e.keyCode !== 229 &&
            matchMedia("(min-width:1024px)").matches
          ) {
            e.preventDefault();
            e.currentTarget.form.requestSubmit();
          }
        }}
        maxLength={3000}
        placeholder="Write a message…"
        value={text}
        disabled={status === "Sending…"}
        onChange={(e) => {
          setText(e.target.value);
          setStatus("");
          retry.current = "";
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span role="status" className="text-sm">
          {status || "@ · ./ · #"}
        </span>
        <small>{text.length}/3000</small>
        <button
          className="action disabled:opacity-50"
          disabled={!text.trim() || status === "Sending…"}
        >
          {status.startsWith("Failed") ? "Retry" : "Send"}
        </button>
      </div>
    </form>
  );
}
function Start({ contact, open }) {
  const [peer, setPeer] = useState("");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState([]);
  const [hint, setHint] = useState("");
  const { session } = useAuth();
  const choose = useCallback(
    async (id) => {
      try {
        const result = await request({
          op: "contact",
          peer: id,
          expected: session.anonId,
        });
        if (result.thread) open(result.thread);
        else if (result.available) setPeer(id);
        else setHint("Contact unavailable");
      } catch {
        setHint("Contact unavailable");
      }
    },
    [session.anonId, open]
  );
  useEffect(() => {
    if (contact) {
      const timer = setTimeout(() => choose(contact), 0);
      return () => clearTimeout(timer);
    }
  }, [contact, choose]);
  useEffect(() => {
    if (q.length < 2 || !/^jn[-a-z0-9]*$/i.test(q)) return;
    const c = new AbortController();
    const timer = setTimeout(
      () =>
        request({ op: "search", trigger: "@", q }, c.signal)
          .then((r) => {
            const users = r.items.filter((t) => t.kind === "user");
            setHits(users);
            setHint(users.length ? "" : "No eligible contacts");
          })
          .catch((e) => {
            if (!c.signal.aborted) setHint(e.message);
          }),
      250
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [q]);
  return (
    <>
      {peer ? (
        <>
          <h2 className="font-semibold">To @{peer}</h2>
          <p className="text-sm text-muted">
            Your first message goes to Requests. Messages are encrypted on the
            server, not end-to-end. Designated reviewers can access reported
            messages. References don’t alert others.
          </p>
          <Write key={peer} peer={peer} done={(id) => open(id)} />
        </>
      ) : (
        <>
          <input
            aria-label="Find a contact"
            className="chip w-full"
            value={q}
            maxLength={12}
            placeholder="Search by Janark ID (jn-…)"
            onChange={(e) => {
              setQ(e.target.value.replace(/^@/, ""));
              setHits([]);
              setHint("");
            }}
          />
          <p role="status">{hint}</p>
          {hits.map((h) => (
            <button className="chip" key={h.id} onClick={() => choose(h.id)}>
              {h.id}
            </button>
          ))}
        </>
      )}
    </>
  );
}
function age(ms) {
  const n = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  return n < 1
    ? "now"
    : n < 60
    ? n + "m"
    : n < 1440
    ? Math.floor(n / 60) + "h"
    : Math.floor(n / 1440) + "d";
}
function Menu({ children, label }) {
  return (
    <details
      className="dm-menu"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          e.currentTarget.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          e.currentTarget.open = false;
          e.currentTarget.firstChild.focus();
        }
      }}
    >
      <summary aria-label={label}>
        <Ellipsis size={20} />
      </summary>
      <div
        onClick={(e) => {
          e.currentTarget.parentNode.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
function List({ id, open, close, initialFolder }) {
  const [chosen, choose] = useState(null),
    [before, page] = useState(0),
    [q, type] = useState(""),
    [query, search] = useState("");
  useEffect(() => {
    const timer = setTimeout(
      () => search(q.trim().replace(/^@/, "").toLowerCase()),
      220
    );
    return () => clearTimeout(timer);
  }, [q]);
  const tab = chosen || initialFolder || "Inbox";
  const { data, status, act } = useData("inbox", "", before, true, tab, query);
  const change = (name) => {
    choose(name);
    page(0);
    type("");
    search("");
  };
  const link = (target) => ({
    href: path(target),
    onClick: (e) => {
      if (open && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        open(target);
      }
    },
  });
  const rows = data?.items.slice(0, open ? 8 : 50);
  return (
    <section className="dm-list" aria-label="Conversations">
      <div className="dm-bar">
        <h1 className="flex-1 text-xl font-bold">Messages</h1>
        {data?.requests && (
          <Link {...link("new")} className="dm-new" aria-label="New message">
            <SquarePen size={17} />
            New message
          </Link>
        )}
        {!open && (
          <Menu label="Inbox options">
            {["Archived", "Blocked"].map((v) => (
              <button key={v} onClick={() => change(v)}>
                {v}
              </button>
            ))}
            {data?.notifications && (
              <Link href={portalHref("/notifications")}>
                Communication preferences
              </Link>
            )}
            {data?.reviewer && (
              <Link href={path("reports")}>Review reported messages</Link>
            )}
          </Menu>
        )}
      </div>
      <label className="dm-search">
        <Search size={17} />
        <input
          type="search"
          maxLength={32}
          aria-label="Search conversations"
          placeholder="Search conversations"
          value={q}
          onChange={(e) => {
            page(0);
            type(e.target.value);
          }}
        />
      </label>
      <nav aria-label="Message folders">
        {[
          "Inbox",
          "Requests",
          ...(["Blocked", "Archived"].includes(tab) ? [tab] : []),
        ].map((v) => (
          <button
            key={v}
            aria-current={tab === v ? "page" : undefined}
            onClick={() => change(v)}
          >
            {v}
            {v === "Requests" && data ? " (" + data.requestCount + ")" : ""}
          </button>
        ))}
      </nav>
      <div className="dm-scroll" key={tab + before + query}>
        {status}
        {data &&
          (tab === "Blocked" ? (
            <>
              {data.blocks
                .filter((p) => p.includes(query))
                .map((peer) => (
                  <div key={peer} className="dm-bar">
                    {peer}
                    <button onClick={() => act({ op: "unblock", peer })}>
                      Unblock
                    </button>
                  </div>
                ))}
              {!data.blocks.some((p) => p.includes(query)) && (
                <p>No blocked contacts.</p>
              )}
            </>
          ) : (
            <>
              {rows.map((t) => (
                <Link
                  key={t.id}
                  {...link(t.id)}
                  className="dm-row"
                  aria-current={id === t.id ? "page" : undefined}
                  data-unread={!!t.unread}
                >
                  <Avatar
                    person={{ anonId: t.peer, avatarId: t.avatarId }}
                    size={42}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between">
                      <strong>{t.peer}</strong>
                      <small>{age(t.sent)}</small>
                    </span>
                    <span className="block truncate">
                      {t.muted ? "Muted · " : ""}
                      {t.state === "pending"
                        ? t.incoming
                          ? "Incoming · "
                          : "Sent · "
                        : ""}
                      {t.preview}
                    </span>
                  </span>
                  {!!t.unread && (
                    <b aria-label={t.unread + " unread"}>{t.unread}</b>
                  )}
                </Link>
              ))}
              {!rows.length && (
                <p>
                  {query
                    ? "No matching conversations."
                    : tab === "Requests"
                    ? "No message requests."
                    : tab === "Archived"
                    ? "No archived conversations."
                    : "No conversations yet."}
                </p>
              )}
              {before > 0 && <button onClick={() => page(0)}>Latest</button>}
              {!open && data.next && (
                <button onClick={() => page(data.next)}>
                  Older conversations
                </button>
              )}
            </>
          ))}
      </div>
      {open && (
        <Link className="dm-all" href={path()} onClick={close}>
          See all messages <ArrowUpRight size={16} />
        </Link>
      )}
    </section>
  );
}
function Report({ m, act, id }) {
  const [reported, set] = useState(false);
  return reported ? (
    <small role="status">Reported</small>
  ) : (
    <details data-report="">
      <summary className="text-xs">Report</summary>
      <form
        className="grid gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await act({
              op: "report",
              thread: id,
              id: m.id,
              reason: new FormData(e.currentTarget).get("reason"),
            })
          )
            set(true);
        }}
      >
        <select aria-label="Reason" name="reason">
          {[
            "harassment",
            "threat",
            "spam",
            "impersonation",
            "fraud",
            "unwanted contact",
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <button>Share only this message with reviewers</button>
      </form>
    </details>
  );
}
const day = (ms) =>
  new Date(ms).toLocaleDateString("en-IN", { dateStyle: "medium" });
const time = (ms) =>
  new Date(ms).toLocaleTimeString("en-IN", { timeStyle: "short" });
function History({ t, id, act }) {
  const { session } = useAuth();
  const [history, set] = useState({ items: [], older: t.older });
  const [error, fail] = useState(""),
    [waiting, wait] = useState(false);
  const box = useRef(),
    anchor = useRef(),
    bottom = useRef(true),
    busy = useRef(false);
  const items = [
    ...new Map([...history.items, ...t.items].map((m) => [m.seq, m])).values(),
  ];
  const last = items.at(-1);
  const seq = last?.seq,
    mine = last?.mine;
  const jump = () => {
    box.current.scrollTop = box.current.scrollHeight;
    bottom.current = true;
    wait(false);
  };
  useLayoutEffect(() => {
    if (anchor.current) {
      const { height, top } = anchor.current;
      box.current.scrollTop = top + box.current.scrollHeight - height;
      anchor.current = null;
    }
  }, [history]);
  useLayoutEffect(() => {
    if (!seq) return;
    if (bottom.current || mine) jump();
    else wait(true);
  }, [seq, mine]);
  useEffect(() => {
    if (
      !seq ||
      waiting ||
      !t.unread ||
      t.state !== "active" ||
      document.hidden ||
      !bottom.current
    )
      return;
    request({ op: "seen", thread: id, seq, expected: session.anonId })
      .then(() => window.dispatchEvent(new Event("janark-refresh")))
      .catch(() => {});
  }, [t, waiting, seq, id, session.anonId]);
  async function earlier() {
    if (!history.older || busy.current || !items.length) return;
    busy.current = true;
    fail("");
    try {
      const page = await request({
        op: "thread",
        thread: id,
        before: items[0].seq,
        expected: session.anonId,
      });
      if (!box.current) return;
      anchor.current = {
        height: box.current.scrollHeight,
        top: box.current.scrollTop,
      };
      set({ items: [...page.items, ...history.items], older: page.older });
    } catch {
      fail("Could not load earlier messages. Retry");
    } finally {
      busy.current = false;
    }
  }
  return (
    <div className="dm-history">
      <div
        className="dm-scroll"
        ref={box}
        tabIndex={0}
        aria-label="Message history"
        onScroll={(e) => {
          const el = e.currentTarget;
          bottom.current =
            el.scrollHeight - el.clientHeight - el.scrollTop < 36;
          if (bottom.current) wait(false);
          if (el.scrollTop < 16 && !error) void earlier();
        }}
      >
        {history.older && (
          <button onClick={earlier}>{error || "Earlier messages"}</button>
        )}
        {items.map((m, i) => {
          const prev = items[i - 1],
            next = items[i + 1];
          const date = !prev || day(prev.sent) !== day(m.sent);
          const end =
            !next || m.mine !== next.mine || day(next.sent) !== day(m.sent);
          return (
            <article key={m.id} data-mine={m.mine}>
              {date && <div className="dm-day">{day(m.sent)}</div>}
              <p>
                <Inline text={m.text} links={m.links} />
              </p>
              <div className="dm-meta">
                {!m.mine && <Report m={m} act={act} id={id} />}
                {end && <time>{time(m.sent)}</time>}
              </div>
            </article>
          );
        })}
      </div>
      <span role="status" className="sr-only">
        {last && !last.mine
          ? "Latest incoming message at " +
            time(last.sent) +
            " · " +
            items.length
          : ""}
      </span>
      {waiting && (
        <button className="dm-jump" onClick={jump}>
          New messages ↓
        </button>
      )}
    </div>
  );
}
function Thread({ id, close, minimise, selectFolder }) {
  const router = useRouter();
  const { data: t, act, status } = useData("thread", id);
  const folder = !t
    ? null
    : t.archived
    ? "Archived"
    : t.state === "pending"
    ? "Requests"
    : "Inbox";
  useEffect(() => {
    if (folder) selectFolder?.(folder);
  }, [folder, selectFolder]);
  const leave = close || (() => router.replace(path()));
  const action = async (op, extra = {}, end = false) => {
    if ((await act({ op, thread: id, ...extra })) && end) leave();
  };
  return (
    <>
      <div className="dm-bar">
        {!close && (
          <Link className="dm-back" href={path()} aria-label="Back to inbox">
            <ArrowLeft size={20} />
          </Link>
        )}
        {t ? (
          <>
            <Link
              className="flex min-w-0 flex-1 items-center gap-2 font-semibold"
              href={profile(t.peer)}
            >
              <Avatar
                person={{ anonId: t.peer, avatarId: t.avatarId }}
                size={32}
              />
              <span className="truncate">{t.peer}</span>
            </Link>
            <Menu label="Conversation options">
              <Link href={profile(t.peer)}>View profile</Link>
              {close && <Link href={path(id)}>Open full conversation</Link>}
              <button onClick={() => action("mute", { enabled: !t.muted })}>
                {t.muted ? "Unmute" : "Mute"}
              </button>
              <button
                onClick={() =>
                  action("archive", { enabled: !t.archived }, true)
                }
              >
                {t.archived ? "Unarchive" : "Archive"}
              </button>
              <button
                onClick={() => {
                  if (window.confirm("Block contact?"))
                    void action("block", { peer: t.peer }, true);
                }}
              >
                Block
              </button>
              <button
                onClick={(e) => {
                  const node = Array.from(
                    e.currentTarget
                      .closest(".dm-thread")
                      .querySelectorAll("[data-report]")
                  ).at(-1);
                  if (node) {
                    node.open = true;
                    node.querySelector("select").focus();
                  } else
                    window.alert(
                      "Choose Report under an incoming message. Load earlier messages if needed."
                    );
                }}
              >
                Report
              </button>
            </Menu>
          </>
        ) : (
          <span className="flex-1">Conversation</span>
        )}
        {close && (
          <>
            <button aria-label="Minimise conversation" onClick={minimise}>
              <Minus size={18} />
            </button>
            <button aria-label="Close conversation" onClick={close}>
              <X size={18} />
            </button>
          </>
        )}
      </div>
      {status}
      {t && (
        <>
          <History t={t} act={act} id={id} />
          {t.state === "active" ? (
            <Write thread={id} peer={t.peer} done={() => {}} />
          ) : t.incoming ? (
            <div className="dm-request">
              <Link href={profile(t.peer)}>View public activity</Link>
              <button className="action" onClick={() => action("accept")}>
                Accept
              </button>
              <button onClick={() => action("decline", {}, true)}>
                Decline
              </button>
            </div>
          ) : (
            <p className="p-4">Waiting for acceptance.</p>
          )}
        </>
      )}
    </>
  );
}
function Conversation({
  id,
  contact,
  open,
  close,
  minimise,
  allowNew,
  selectFolder,
}) {
  return (
    <section className="dm-thread" aria-label="Conversation">
      {id === "new" ? (
        <>
          <div className="dm-bar">
            <strong className="flex-1">New message</strong>
            {close ? (
              <button aria-label="Close conversation" onClick={close}>
                <X size={18} />
              </button>
            ) : (
              <Link href={path()}>Back to inbox</Link>
            )}
          </div>
          <div className="dm-start">
            <Start contact={contact} open={open} />
          </div>
        </>
      ) : id ? (
        <Thread
          id={id}
          selectFolder={selectFolder}
          close={close}
          minimise={minimise}
        />
      ) : (
        <div className="dm-empty">
          <MessagesSquare size={36} />
          <h2>Choose a conversation</h2>
          <p>Open a thread or start a conversation by Janark ID.</p>
          {allowNew && (
            <Link href={path("new")} className="action">
              New message
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
export function Messages({ id, contact }) {
  const [folder, selectFolder] = useState(null);
  const viewport = useRef();
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const resize = () => {
      if (vv.scale === 1)
        viewport.current.style.setProperty("--visible", vv.height + "px");
    };
    resize();
    vv.addEventListener("resize", resize);
    return () => vv.removeEventListener("resize", resize);
  }, []);
  const router = useRouter();
  const open = useCallback((key) => router.replace(path(key)), [router]);
  const { data, status } = useData("summary");
  return (
    <div ref={viewport} className="dm dm-page" data-selected={!!id}>
      {data?.inbox ? (
        <>
          <List initialFolder={folder} id={id} />
          <Conversation
            selectFolder={selectFolder}
            key={id + ":" + contact}
            id={id}
            contact={contact}
            open={open}
            allowNew={data.requests}
          />
        </>
      ) : (
        status || <p>Messaging unavailable.</p>
      )}
    </div>
  );
}
export function nextWindows(current, id, mode = "open") {
  if (mode === "close") return current.filter((w) => w.id !== id);
  if (mode === "min")
    return current.map((w) => (w.id === id ? { id, min: true } : w));
  const list = current.filter((w) => w.id !== id);
  if (list.filter((w) => !w.min).length >= 2) {
    const oldest = list.findIndex((w) => !w.min);
    list[oldest] = { id: list[oldest].id, min: true };
  }
  return [...list, { id, min: false }];
}
function Tab({ id, change }) {
  if (id === "new")
    return <button onClick={() => change(id)}>New message</button>;
  return <Seat id={id} change={change} />;
}
function Seat({ id, change }) {
  const { data } = useData("seat", id);
  return (
    <span className="flex items-center">
      <button onClick={() => change(id)}>
        {data?.peer || "Chat"}
        {!!data?.unread && <b aria-label="Unread"> ●</b>}
      </button>
      <button
        aria-label="Close minimised conversation"
        onClick={() => change(id, "close")}
      >
        <X size={16} />
      </button>
    </span>
  );
}
export function MessageIcon({ style, count }) {
  const pathname = usePathname();
  const full = /\/messages(\/|$)/.test(pathname);
  const [wide, setWide] = useState(false),
    [panel, show] = useState(false),
    [windows, set] = useState([]);
  const icon = useRef(),
    root = useRef();
  const dismiss = useCallback(() => {
    show(false);
    icon.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const mq = matchMedia(desktop);
    const sync = () => {
      setWide(mq.matches);
      if (!mq.matches) show(false);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const [previous, remember] = useState(pathname);
  if (previous !== pathname) {
    remember(pathname);
    show(false);
  }
  useEffect(() => {
    if (!panel) return;
    const outside = (e) => {
      if (!root.current?.contains(e.target)) dismiss();
    };
    const esc = (e) => {
      if (e.key === "Escape") dismiss();
    };
    document.addEventListener("click", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("click", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [panel, dismiss]);
  const change = useCallback(
    (id, mode) => {
      dismiss();
      set((prev) => nextWindows(prev, id, mode));
    },
    [dismiss]
  );
  const finish = useCallback(
    (id) =>
      set((prev) =>
        nextWindows(
          prev.filter((w) => w.id !== "new"),
          id
        )
      ),
    []
  );
  const dock = wide && !full && windows.length > 0;
  return (
    <div className="relative" ref={root}>
      <Link
        ref={icon}
        href={path()}
        className={style}
        title="Messages"
        aria-label={"Messages, " + count + " unread conversations"}
        aria-expanded={wide && !full ? panel : undefined}
        onClick={(e) => {
          if (
            wide &&
            !full &&
            !e.metaKey &&
            !e.ctrlKey &&
            !e.shiftKey &&
            !e.altKey
          ) {
            e.preventDefault();
            show(!panel);
          }
        }}
      >
        <MessageCircle className="h-5 w-5" />
        {count > 0 && (
          <span className="absolute right-0 top-0 rounded-full bg-amber px-1.5 text-xs text-on-amber">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </Link>
      {panel && wide && !full && (
        <div className="dm dm-panel">
          <List open={change} close={dismiss} />
        </div>
      )}
      {dock &&
        createPortal(
          <div className="dm dm-dock">
            <div className="dm-tabs">
              {windows
                .filter((w) => w.min)
                .map((w) => (
                  <Tab key={w.id} id={w.id} change={change} />
                ))}
            </div>
            {windows
              .filter((w) => !w.min)
              .map((w) => (
                <Conversation
                  key={w.id}
                  id={w.id}
                  open={finish}
                  minimise={() => change(w.id, "min")}
                  close={() => change(w.id, "close")}
                />
              ))}
          </div>,
          document.body
        )}
    </div>
  );
}
