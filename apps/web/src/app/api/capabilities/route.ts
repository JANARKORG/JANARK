import { capabilities } from "@/lib/capabilities";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(capabilities(), { headers: { "Cache-Control": "private, no-store" } });
}
