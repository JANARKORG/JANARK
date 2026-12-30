export function GET() {
  return new Response("# No authorized advertising sellers.\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
