import { prisma } from "./db";
import { drain } from "./outbox";
import { projectCivic } from "./project-civic";

export function startProjectionWorker() {
  async function run() {
    try {
      const result = await drain(prisma, projectCivic, 100);
      const oldest = await prisma.projectionJob.findFirst({
        where: { deliveredAt: null }, orderBy: { id: "asc" }, select: { id: true, createdAt: true },
      });
      if (oldest && (result.failed || Date.now() - oldest.createdAt.getTime() > 60_000)) {
        console.error("[projections] stalled", oldest.id, oldest.createdAt);
      }
    } catch {
      console.error("[projections] unable to drain queue");
    } finally {
      setTimeout(run, 5000).unref();
    }
  }
  void run();
}
