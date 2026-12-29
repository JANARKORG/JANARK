import type { ReactNode } from "react";
import Link from "next/link";
import { IconChat, IconFileText, IconFlame, IconMegaphone } from "./Icons";
import { portalHref } from "@/lib/paths";

const CONVERT = [
  {
    href: "/reports/new",
    label: "Convert to Report",
    hint: "Document what happened and where.",
    Icon: IconFileText,
  },
  {
    href: "/issues/new",
    label: "Raise an Issue",
    hint: "Explain a recurring problem and its impact.",
    Icon: IconFlame,
  },
  {
    href: "/petitions/new",
    label: "Start a Petition",
    hint: "Ask for a specific change and gather support.",
    Icon: IconMegaphone,
  },
  {
    href: "/feed/new",
    label: "Start a Discussion",
    hint: "Invite others to share ideas and experiences.",
    Icon: IconChat,
  },
] as const;

export function PostTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="mt-2 text-balance font-display text-2xl font-semibold leading-[1.16] tracking-tight sm:text-[2rem] lg:text-[2.125rem]">
      {children}
    </h1>
  );
}

export function PostDetail({ category, children }: { category: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[840px] px-4 pb-10 pt-4 text-navy sm:px-7 sm:pt-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <Link href={portalHref("/")} className="py-2 font-medium text-muted hover:text-link">← Feed</Link>
        <span aria-hidden className="h-3 w-px bg-line" />
        <span className="font-bold uppercase tracking-[0.13em] text-link">{category}</span>
      </div>
      {children}
      <section className="mt-6 border-t border-line pt-5">
        <h2 className="font-display text-2xl font-semibold tracking-tight">Take this further</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {CONVERT.map(({ href, label, hint, Icon }) => (
            <li key={href}>
              <Link href={portalHref(href)}
                className="group flex h-full gap-3 rounded-lg border border-line bg-cream p-4 transition-colors hover:border-amber hover:bg-amber/10 focus-visible:outline-2 focus-visible:outline-offset-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber/20 text-navy">
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-1 text-sm font-semibold">
                    {label}<span aria-hidden className="text-link transition-transform motion-safe:group-hover:translate-x-1">→</span>
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted">{hint}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
