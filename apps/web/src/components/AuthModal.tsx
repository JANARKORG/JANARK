"use client";

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  getPhoneSession,
  isLoggedInClient,
  requirePhoneVoterKey,
  savePhoneSession,
  type PhoneSession,
} from "@/lib/client-id";
import { clearTabDrafts, sessionEnded, sessionVerified } from "@/lib/draft-storage";
import { PhoneAuth } from "@/components/PhoneAuth";

import { PreviewProfile, usePreviewGuest } from "./PreviewProfile";

type AuthCtx = {
  sandbox:boolean;
  previewUntil: number;
  profile: ReturnType<typeof usePreviewGuest>;
  session: PhoneSession | null;
  sessionReady: boolean;
  /** Open login modal only when an action needs auth */
  openLogin: (opts?: {
    reason?: string;
    onSuccess?: (session: PhoneSession) => void;
  }) => void;
  closeLogin: () => void;
  /**
   * Returns a sentinel if logged in; otherwise opens modal and returns null.
   * Real identity is bound server-side from the httpOnly session cookie.
   */
  ensureAuth: (reason?: string) => string | null;
  refreshSession: () => void;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children, sandbox=false, previewUntil = 0 }: { sandbox?:boolean; children: ReactNode; previewUntil?: number }) {
  const profile = usePreviewGuest(previewUntil);
  const [session, setSession] = useState<PhoneSession | null>(null);
  /** Keep session null until after mount so SSR HTML matches the first client paint. */
  const [sessionReady, setSessionReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("post or react");
  const [onSuccess, setOnSuccess] = useState<
    ((s: PhoneSession) => void) | null
  >(null);

  // Only a cookie-backed response can authorize restoring a private draft.
  const refreshSession = useCallback(() => {
    if (!getPhoneSession()) setSession(null);
  }, []);

  useEffect(() => {
    let generation = 0;
    function reset() {
      generation++;
      clearTabDrafts();
      setSession(null);
      setSessionReady(true);
      setOnSuccess(null);
      setOpen(false);
    }
    async function reconcile() {
      const current = ++generation;
      setSessionReady(false);
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
        const data = response.ok ? await response.json() : null;
        if (current !== generation) return;
        if (data?.session?.anonId) {
          savePhoneSession(data.session);
          setSession(data.session);
        } else if (response.status === 401 || response.status === 404) {
          if (getPhoneSession()) {
            clearTabDrafts();
            try { localStorage.removeItem("janark_phone_session"); } catch { /* unavailable */ }
          }
          setSession(null);
        } else return;
        setSessionReady(true);
      } catch { /* Do not restore a private draft from an unverified local hint. */ }
    }
    function verified(event: Event) {
      generation++;
      setSession((event as CustomEvent<PhoneSession>).detail);
      setSessionReady(true);
    }
    function changed(event: StorageEvent) {
      if (event.key !== "janark_phone_session" && event.key !== null) return;
      reset();
      if (event.newValue) void reconcile();
    }
    function restored(event: PageTransitionEvent) {
      if (event.persisted) void reconcile();
    }
    window.addEventListener("janark:refresh-session", reconcile);
    window.addEventListener(sessionEnded, reset);
    window.addEventListener(sessionVerified, verified);
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", restored);
    void reconcile();
    return () => {
      generation++;
      window.removeEventListener("janark:refresh-session", reconcile);
      window.removeEventListener(sessionEnded, reset);
      window.removeEventListener(sessionVerified, verified);
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", restored);
    };
  }, []);

  const closeLogin = useCallback(() => {
    setOpen(false);
    setOnSuccess(null);
  }, []);

  const openLogin = useCallback(
    (opts?: {
      reason?: string;
      onSuccess?: (session: PhoneSession) => void;
    }) => {
      if (isLoggedInClient()) {
        opts?.onSuccess?.(getPhoneSession()!);
        return;
      }
      setReason(opts?.reason ?? "post or react on Janark");
      setOnSuccess(() => opts?.onSuccess ?? null);
      setOpen(true);
    },
    [],
  );

  const ensureAuth = useCallback(
    (actionReason?: string) => {
      const key = requirePhoneVoterKey();
      if (key) return key;
      openLogin({
        reason: actionReason ?? "post or react on Janark",
      });
      return null;
    },
    [openLogin],
  );

  return (
    <Ctx.Provider
      value={{
        sandbox, previewUntil, profile, sessionReady,
        session: sessionReady ? session : null,
        openLogin,
        closeLogin,
        ensureAuth,
        refreshSession,
      }}
    >
      {children}
      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-chrome/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeLogin();
          }}
        >
          <div className="max-h-[min(92dvh,100%)] w-full max-w-md overflow-y-auto border border-line bg-white shadow-xl sm:max-h-[90vh] pb-[env(safe-area-inset-bottom,0px)]">
            {previewUntil ? <PreviewProfile profile={profile} until={previewUntil} close={closeLogin} /> : <>
            <div className="sticky top-0 z-10 border-b border-line bg-cream px-4 py-4 sm:px-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Login required
                  </p>
                  <h2
                    id="login-modal-title"
                    className="font-display mt-1 text-xl text-navy sm:text-2xl"
                  >
                    {sandbox?"Temporary profile":"Log in with your phone"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeLogin}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center text-muted hover:text-navy"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
              <p className="mt-2 text-sm text-muted">
                To {reason}, {sandbox?"create a profile or use your saved code.":"confirm with a one-time code."}
              </p>
            </div>

            {!sandbox && <div className="space-y-3 border-b border-line bg-sand/40 px-4 py-4 text-sm text-navy/90 sm:px-5">
              <p className="font-medium text-navy">
                We keep complete anonymity
              </p>
              <p className="text-muted">
                Your identity stays private. Phone OTP only proves you are a
                real person — it is never used as a public label.
              </p>
              <ul className="list-disc space-y-1.5 pl-5 text-muted">
                <li>Your phone number is never shown publicly.</li>
                <li>We store only a one-way hash — not your plaintext number.</li>
                <li>
                  You get a public{" "}
                  <strong className="text-navy">anonymity ID</strong> (e.g.
                  jn-a7k2m9xq) so others can see your posts and reactions —
                  never your number.
                </li>
                <li>No name, email, or real-world identity is required.</li>
              </ul>
            </div>}

            <div className="p-4 sm:p-5">
              <PhoneAuth
                onVerified={(s) => {
                  setSession(s);
                  onSuccess?.(s);
                  closeLogin();
                }}
              />
            </div>
            </>}
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

const subscribeToMount = () => () => {};
// A streamed component can hydrate after its parent has resolved the session.
// Match its server status screen until this particular boundary has hydrated.
export function useHydratedSession() {
  const auth = useAuth();
  const mounted = useSyncExternalStore(subscribeToMount, () => true, () => false);
  return { session: mounted && auth.sessionReady ? auth.session : null, sessionReady: mounted && auth.sessionReady };
}

export function DraftSessionCheck() {
  return (
    <p className="p-6 text-sm" role="status">
      Checking session before loading your draft…{" "}
      <button type="button" className="underline"
        onClick={() => window.dispatchEvent(new Event("janark:refresh-session"))}>
        Retry
      </button>
    </p>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
