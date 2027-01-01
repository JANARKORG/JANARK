"use client";

import {useAuth} from "./AuthModal";
import { sessionVerified } from "@/lib/draft-storage";
import { useCallback, useEffect, useState } from "react";
import {
  clearPhoneSession,
  getPhoneSession,
  savePhoneSession,
  type PhoneSession,
} from "@/lib/client-id";
import {
  TurnstileField,
  turnstileEnabledClient,
} from "@/components/TurnstileField";

type Props = {
  onVerified?: (session: PhoneSession) => void;
};

/**
 * Log in with phone number + OTP.
 * Proves one real person; we store a one-way hash — number never shown.
 * Auth cookie is httpOnly; browser only keeps public anon hint fields.
 */
export function PhoneAuth({ onVerified }: Props) {
  const {sandbox}=useAuth();
  const [session, setSession] = useState<PhoneSession | null>(null);
  const [returning,setReturning]=useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"idle" | "otp">("idle");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hp, setHp] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const needTurnstile = turnstileEnabledClient();

  const onTurnstile = useCallback((token: string | null) => {
    setTurnstileToken(token);
  }, []);

  useEffect(() => {
    setSession(getPhoneSession());
  }, []);

  async function requestOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (needTurnstile && !turnstileToken) {
        setError("Complete the human verification challenge");
        return;
      }
      if(sandbox && !/^(?:91)?[6-9]\d{9}$/.test(phone.replace(/[ +()-]/g,""))){
        setError("Enter a valid Indian mobile number.");return;
      }
      if(sandbox && returning){setStep("otp");return}
      const res = await fetch(sandbox?"/api/auth/sandbox":"/api/auth/phone/request", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(sandbox?{step:"request"}:{phone}),
          website: hp,
          ...(turnstileToken ? { turnstileToken } : {}),
        }),
      });
      const text = await res.text();
      let data: {
        error?: string;
        hint?: string;
        devCode?: string;
      } = {};
      try {
        data = text ? (JSON.parse(text) as typeof data) : {};
      } catch {
        setError(
          res.ok
            ? "Network error"
            : "Phone sign-in is temporarily unavailable. Please try again later.",
        );
        return;
      }
      if (!res.ok) {
        setError(data.error ?? "Could not send OTP");
        return;
      }
      setHint(data.hint ?? null);
      setDevCode(data.devCode ?? null);
      setStep("otp");
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (needTurnstile && !turnstileToken) {
        setError("Complete the human verification challenge");
        return;
      }
      const res = await fetch(sandbox?"/api/auth/sandbox":"/api/auth/phone/verify", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(sandbox?{step:returning?"login":"verify"}:{phone}),
          code,
          website: hp,
          ...(turnstileToken ? { turnstileToken } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Verification failed");
        return;
      }
      savePhoneSession(data.session);
      window.dispatchEvent(new CustomEvent(sessionVerified, { detail: data.session }));
      setSession(data.session);
      onVerified?.(data.session);
      setStep("idle");
      setCode("");
      setDevCode(null);
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  if (session) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-navy">
          Logged in ·{" "}
          <strong>
            {session.anonId ? `Anon ${session.anonId}` : "anonymous"}
          </strong>
          {session.hint ? ` (${session.hint})` : ""}
        </p>
        <p className="text-xs text-muted">
          Your anonymity ID is public; your phone number is never shown.
        </p>
        <button
          type="button"
          className="text-xs text-link underline"
          onClick={() => {
            void clearPhoneSession().then(confirmed => { if (confirmed) setSession(null); });
          }}
        >
          Log out
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">
        {sandbox?"Temporary access":"Phone OTP"}
      </p>
      <p className="mt-1 text-sm text-muted">
        {sandbox?"Your number stays in this browser. No SMS is sent. Your saved access code is the only way back into your temporary profile. Create a new profile on or after 26 January 2027.":"Enter your mobile for a one-time code."}
      </p>
      {sandbox && step==="idle" && <div className="flex gap-2">
        {[false,true].map(existing=><button type="button" key={String(existing)} disabled={busy}
          aria-pressed={returning===existing} className="rounded-lg border border-line px-3 py-3 text-sm aria-pressed:bg-navy aria-pressed:text-white"
          onClick={()=>{setReturning(existing);setError(null)}}>{existing?"Use saved code":"New profile"}</button>)}
      </div>}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}

      <input
        tabIndex={-1}
        autoComplete="off"
        value={hp}
        onChange={(e) => setHp(e.target.value)}
        className="absolute -left-[9999px] h-0 w-0 opacity-0"
        aria-hidden
        name="website"
      />

      {needTurnstile && (
        <TurnstileField onToken={onTurnstile} />
      )}

      {step === "idle" ? (
        <form onSubmit={requestOtp} className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <input
            required
            inputMode="numeric"
            autoComplete="tel"
            placeholder="10-digit mobile"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full min-w-0 flex-1 border border-line bg-white px-3 py-3 text-base outline-none focus:border-amber sm:min-w-[180px] sm:py-2 sm:text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full bg-chrome px-4 py-3 text-sm text-on-chrome disabled:opacity-60 sm:w-auto sm:py-2"
          >
            {busy ? "Preparing…" : sandbox?"Continue":"Send OTP"}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyOtp} className="mt-3 space-y-2">
          {sandbox ? returning ? <p>Enter the access code you saved when you created your profile.</p> :
            <div className="space-y-3 rounded-lg bg-cream p-4">
              <strong>Save your private profile access code now</strong>
              <code className="block select-all break-all text-base font-bold">{devCode}</code>
              <p>Save it in a password manager. Anyone with this code can access your profile. We cannot show it again or recover it.</p>
              <label className="flex items-center gap-2"><input type="checkbox" required/>I’ve saved my code.</label>
              <p>Paste it below within 10 minutes to finish setup.</p>
            </div> : <>
              <p className="text-xs text-muted">OTP sent to number ending {hint}</p>
              {devCode && <p className="text-xs text-link">Dev OTP <strong>{devCode}</strong></p>}
            </>}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <input
              required
              type={sandbox?"password":"text"}
              autoComplete={sandbox?(returning?"current-password":"new-password"):"one-time-code"}
              inputMode={sandbox?"text":"numeric"}
              maxLength={sandbox?48:6}
              aria-label={sandbox?"Profile access code":"6-digit OTP"}
              placeholder={sandbox?"Paste saved code":"6-digit OTP"}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full border border-line bg-white px-3 py-3 text-base outline-none focus:border-amber sm:w-36 sm:py-2 sm:text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full bg-amber px-4 py-3 text-sm font-semibold text-on-amber disabled:opacity-60 sm:w-auto sm:py-2"
            >
              {busy ? "Verifying…" : sandbox&&!returning?"Create temporary profile":"Log in"}
            </button>
            <button
              type="button"
              className="py-2 text-xs text-muted underline"
              disabled={busy} onClick={() => {setStep("idle");setDevCode(null);setCode("");setError(null)}}
            >
              {sandbox?"Back":"Change number"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
