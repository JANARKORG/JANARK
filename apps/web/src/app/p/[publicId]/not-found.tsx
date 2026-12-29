import Link from "next/link";
import { portalHref } from "@/lib/paths";

export default function MissingPost() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-display text-2xl">Post not found</h1>
      <Link href={portalHref("/")} className="text-link underline">Back to the community feed</Link>
    </section>
  );
}
