"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "../AuthModal";
import { portalHref } from "@/lib/paths";
import { preview, request } from "./Editor";

export function ContactLink({ peer }: { peer: string }) {
  const expected = useAuth().session?.anonId;
  const [target, set] = useState<{
    peer: string;
    expected: string;
    href: string;
  }>();
  useEffect(() => {
    if (!preview || !expected) return;
    const controller = new AbortController();
    request({ op: "contact", peer, expected }, controller.signal)
      .then((r) => {
        if (!controller.signal.aborted)
          set(
            r.available
              ? {
                  peer,
                  expected,
                  href: portalHref("/messages/" + (r.thread || "new/" + peer)),
                }
              : undefined
          );
      })
      .catch(() => {
        if (!controller.signal.aborted) set(undefined);
      });
    return () => controller.abort();
  }, [expected, peer]);
  return target && target.peer === peer && target.expected === expected ? (
    <Link
      className="rounded-lg border border-line px-3 py-2 text-sm font-semibold"
      href={target.href}
    >
      Message
    </Link>
  ) : null;
}
