"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { portalHref } from "@/lib/paths";
import { postTypes } from "./civic-post-types";

/** The composer owns post-type selection, authentication and attachments. */
export function CreateActionMenu() {
  const pathname = usePathname().replace(/\/$/, "");
  if (!pathname || /\/(communities|events|explore|settings|donate|messages|notifications)(\/|$)/.test(pathname)
    || postTypes.some(({path}) => pathname.endsWith(path))) return null;

  return (
    <Link
      href={portalHref("/share/new")}
      aria-label="Quick share"
      title="Quick share"
      className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] right-[max(0.75rem,env(safe-area-inset-right))] z-[90] flex h-12 w-12 items-center justify-center gap-2 rounded-full bg-amber font-semibold text-on-amber shadow-sm transition hover:bg-amber-bright focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy motion-safe:hover:-translate-y-0.5 xl:bottom-[max(1.25rem,env(safe-area-inset-bottom))] xl:w-auto xl:px-5"
    >
      <span aria-hidden="true" className="text-2xl leading-none">+</span>
      <span className="hidden text-sm xl:inline">Quick share</span>
    </Link>
  );
}
