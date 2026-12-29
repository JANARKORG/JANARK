import { canDeliverUpload } from "@/lib/upload-visibility";
import { capabilities } from "@/lib/capabilities";
import { NextResponse } from "next/server";
import { getStorageProvider, isValidUploadKey } from "@/lib/object-storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ filename: string }> };

/**
 * Serve citizen uploads via StorageProvider (local disk or SeaweedFS).
 * Next.js production does not pick up new files under /public — this route does.
 * Public URL pattern stays /uploads/{key} (ADR-0001).
 */
export async function GET(_req: Request, ctx: Ctx) {
  const unavailable = () => new Response(null, {
    status: 404, headers: { "Cache-Control": "private, no-store" },
  });
  if (!capabilities().features.mediaDelivery) return unavailable();
  const { filename: key } = await ctx.params;
  if (!key || key !== key.trim() || !isValidUploadKey(key)) return unavailable();

  try {
    if (!await canDeliverUpload(key)) return unavailable();
    const obj = await getStorageProvider().getObject(key);
    if (!obj) return unavailable();

    const headers: Record<string, string> = {
      "Content-Type": obj.contentType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    };
    if (obj.contentLength > 0) {
      headers["Content-Length"] = String(obj.contentLength);
    }

    return new NextResponse(obj.stream, { status: 200, headers });
  } catch {
    console.error("[uploads] visibility or storage unavailable");
    return unavailable();
  }
}
