"use client";

import { useEffect, useState } from "react";
import { Avatar } from "./ProfileAvatar";

const storageKey = "janark_preview_guest_v1";

// A browser-only demo. Never pass this ID to phone auth, draft storage or civic APIs.
export function usePreviewGuest(until: number) {
  const [guest, setGuest] = useState("");
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    function sync() {
      const ended = !until || Date.now() >= until;
      setExpired(ended);
      try {
        if (ended) localStorage.removeItem(storageKey);
        const id = localStorage.getItem(storageKey) || "";
        setGuest(!ended && /^preview-[a-f0-9]{10}$/.test(id) ? id : "");
      } catch { setGuest(""); }
    }
    sync();
    if (!until) return;
    const timer = window.setInterval(sync, 15000);
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, [until]);
  function save(id: string) {
    if (!until || Date.now() >= until) return false;
    try {
      if (id) localStorage.setItem(storageKey, id);
      else localStorage.removeItem(storageKey);
      setGuest(id);
      return true;
    } catch { return false; }
  }
  return { guest, save, expired };
}

export function PreviewProfile({ profile, until, close }: {
  profile: ReturnType<typeof usePreviewGuest>;
  until: number;
  close?: () => void;
}) {
  const [challenge, setChallenge] = useState<{ code: string; expires: number } | null>(null);
  const [suffix, setSuffix] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const { guest, save, expired } = profile;
  const date = new Date(until).toLocaleDateString("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata",
  });
  const button = "min-h-11 rounded-lg bg-amber px-4 py-2 font-semibold text-on-amber hover:bg-amber-bright focus-visible:outline-2";
  function start(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = event.currentTarget.querySelector("input")!;
    const digits = field.value.trim().replace(/[ ()-]/g, "");
    if (!/^(?:[+]?91)?[6-9][0-9]{9}$/.test(digits)) {
      setError("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    setSuffix(digits.slice(-2));
    field.value = "";
    generate();
  }
  function generate() {
    const random = crypto.getRandomValues(new Uint32Array(1))[0];
    const code = String(100000 + random % 900000);
    setChallenge({ code, expires: Math.min(Date.now() + 300000, until) });
    setValue("");
    setError("");
  }
  return (
    <section className="space-y-4 p-5 text-sm text-navy">
      <div className="flex items-center justify-between gap-2">
        <h2 id="login-modal-title" className="font-display text-2xl">Temporary profile</h2>
        {close && <button type="button" onClick={close} aria-label="Close" className="size-11 text-xl">×</button>}
      </div>
      {expired ? <p>The preview has ended. Please create a new profile when registration opens.</p> : <>
        <p className="border-l-2 border-amber pl-3 leading-relaxed">
          This profile is temporary and stays in this browser. <strong>You’ll need to create your profile again on or after {date}.</strong>
        </p>
        {guest ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3" role="status">
              <Avatar person={{ anonId: guest }} size={56} />
              <strong className="font-mono">{guest}</strong>
            </div>
            <p>Preview only. Posting, voting and signing are disabled.</p>
            <button type="button" className="min-h-11 text-link underline" onClick={() => {
              if (!save("")) setError("Could not remove the temporary profile.");
            }}>Remove temporary profile</button>
          </div>
        ) : <>
          <p>The Dev OTP appears here. Janark checks the number format in this browser only. We don’t save the number, send an SMS or verify ownership.</p>
          {!challenge ? (
            <form onSubmit={start} className="space-y-3" autoComplete="off">
              <label className="block font-medium">
                Indian mobile number
                <input type="tel" inputMode="tel" autoComplete="off" required maxLength={20}
                  placeholder="10-digit mobile" className="mt-1 min-h-11 w-full rounded border border-line px-3 text-base" />
              </label>
              <button className={button} type="submit">Generate Dev OTP</button>
            </form>
          ) :
            <form className="space-y-3" onSubmit={event => {
              event.preventDefault();
              if (Date.now() >= challenge.expires) {
                setChallenge(null);
                setError("This code expired. Generate a new one.");
                return;
              }
              if (value !== challenge.code) {
                setError("Enter the six digits shown above.");
                return;
              }
              setChallenge(null);
              setValue("");
              setSuffix("");
              setError(save("preview-" + crypto.randomUUID().slice(0, 11).replace("-", "")) ? "" :
                "Could not save this profile. Check your browser storage settings.");
            }}>
              <p>Mobile ending in ••{suffix}</p>
              <p role="status">Dev OTP <strong className="font-mono text-lg tracking-widest">{challenge.code}</strong> · Valid for 5 minutes</p>
              <input className="min-h-11 w-full rounded border border-line px-3 text-base" aria-label="Enter Dev OTP" required
                autoComplete="off" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" placeholder="6-digit Dev OTP"
                value={value} onChange={e => setValue(e.target.value)} />
              <div className="flex flex-wrap items-center gap-3">
                <button type="submit" className={button}>Create temporary profile</button>
                <button type="button" className="min-h-11 text-link underline" onClick={generate}>New code</button>
                <button type="button" className="min-h-11 text-link underline" onClick={() => {
                  setChallenge(null);
                  setSuffix("");
                  setError("");
                  setValue("");
                }}>Change number</button>
              </div>
            </form>}
        </>}
        {error && <p role="alert" className="text-danger">{error}</p>}
      </>}
    </section>
  );
}
