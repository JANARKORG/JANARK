import registry from "@/lib/civic-registry.json";
import { directory } from "@/lib/civic-registry.mjs";

export function GET() {
  if (process.env.NODE_ENV !== "development" || !process.env.JANARK_PARTICIPATION_DIR)
    return new Response(null, {status:404});
  return Response.json(directory(registry), {headers:{"Cache-Control":"no-store"}});
}
