import { modulesEnabled } from "@/lib/participation/runtime";
import registry from "@/lib/civic-registry.json";
import { directory } from "@/lib/civic-registry.mjs";

export function GET() {
  if (!modulesEnabled())
    return new Response(null, {status:404});
  return Response.json(directory(registry), {headers:{"Cache-Control":"no-store"}});
}
