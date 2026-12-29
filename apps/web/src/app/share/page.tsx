import { redirect } from "next/navigation";
import { portalHref } from "@/lib/paths";

export default function SharesPage() {
  redirect(portalHref("/?type=share"));
}
