import type { ComponentType } from "react";
import {
  IconCalendar, IconFileText, IconGrid, IconHome, IconMapPin,
  IconMegaphone, IconSearch, IconUser,
} from "@/components/Icons";
import { PORTAL_BASE, portalHref } from "@/lib/paths";

export type NavIcon = ComponentType<{ className?: string }>;

export type NavGroup = "discover" | "act" | "insights" | "help" | "you";

export type NavItem = {
  id: string;
  href: string;
  label: string;
  Icon: NavIcon;
  group: NavGroup;
  /** Match path prefix for active state */
  match?: string;
  badge?: string;
  soon?: boolean;
  /** Primary mobile bottom nav */
  mobile?: boolean;
};

export const NAV_GROUP_LABELS: Record<NavGroup, string> = {
  discover: "Discover",
  act: "Participate",
  insights: "Insights",
  help: "Public help",
  you: "You",
};

export const NAV_GROUP_ORDER: NavGroup[] = ["act", "insights", "help"];

export function getPortalNav(): NavItem[] {
  return [
    { id: "home", href: portalHref("/"), label: "Home", Icon: IconHome, group: "discover", mobile: true },
    { id: "explore", href: portalHref("/explore"), label: "Explore", Icon: IconSearch, group: "discover" },
    { id: "communities", href: portalHref("/explore?view=communities"), label: "Communities", Icon: IconGrid, group: "act" },
    { id: "events", href: portalHref("/explore?view=events"), label: "Events", Icon: IconCalendar, group: "act" },
    { id: "news", href: portalHref("/explore?view=news"), label: "Civic News", Icon: IconFileText, group: "act" },
    { id: "pulse", href: portalHref("/dashboard"), label: "Janark Pulse", Icon: IconMapPin, group: "insights", mobile: true },
    { id: "institutions", href: portalHref("/explore?view=institutions"), label: "Public Institutions", Icon: IconHome, group: "help" },
    // Existing mobile bottom tabs.
    { id: "petitions", href: portalHref("/petitions"), label: "Petitions", Icon: IconMegaphone, group: "you", mobile: true },
    { id: "profile", href: portalHref("/login"), label: "Profile", Icon: IconUser, group: "you", match: portalHref("/u"), mobile: true },
  ];
}

/** @deprecated Prefer getPortalNav() so labels stay config-driven. */
export const PORTAL_NAV: NavItem[] = getPortalNav();

export function navIsActive(
  pathname: string,
  item: NavItem,
  search = "",
): boolean {
  const isPortalHome =
    pathname === PORTAL_BASE ||
    pathname === `${PORTAL_BASE}/` ||
    pathname === "/";

  if (item.id === "home") {
    return isPortalHome;
  }

  if (pathname === portalHref("/explore")) {
    const view = new URLSearchParams(search).get("view") || "explore";
    return item.id === (view === "impact" ? "pulse" : view);
  }
  const base = item.match ?? item.href.split("?")[0]!;
  return pathname === base || pathname.startsWith(`${base}/`);
}

/** Grouped nav for side rail / drawer (not mobile tabs). */
export function groupedPortalNav(items: NavItem[] = getPortalNav()) {
  return NAV_GROUP_ORDER.map((group) => ({
    group,
    label: NAV_GROUP_LABELS[group],
    items: items.filter((i) => i.group === group),
  })).filter((g) => g.items.length > 0);
}
