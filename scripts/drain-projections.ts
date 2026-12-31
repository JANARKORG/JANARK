import "dotenv/config";
import { assertProductionStores } from "../apps/web/src/lib/production-stores";
import { prisma } from "../apps/web/src/lib/db";
import { drain, requestRefresh } from "../apps/web/src/lib/outbox";
import { projectCivic } from "../apps/web/src/lib/project-civic";
import mongoose from "mongoose";

async function main() {
  if (!process.env.DATABASE_URL || !process.env.MONGODB_URI || process.env.NODE_ENV !== "production") {
    throw new Error("Use production mode with explicit durable stores");
  }
  assertProductionStores();
  const args = process.argv.slice(2);
  if (args.length) {
    if (args.length !== 3 || args[0] !== "--refresh") throw new Error("Invalid arguments");
    const job = await requestRefresh(prisma, args[1], args[2]);
    console.log({ queued: job.id });
  }
  const result = await drain(prisma, projectCivic, 100);
  const oldest = await prisma.projectionJob.findFirst({
    where: { deliveredAt: null }, orderBy: { id: "asc" }, select: { id: true, createdAt: true },
  });
  console.log({ ...result, oldest, pending: await prisma.projectionJob.count({ where: { deliveredAt: null } }) });
  if (result.failed || (oldest && Date.now() - oldest.createdAt.getTime() > 60_000)) process.exitCode = 1;
}

main().catch(() => {
  console.error("Projection drain failed. Check store configuration and connectivity.");
  process.exitCode = 1;
}).finally(async () => {
  await mongoose.disconnect();
  await prisma.$disconnect();
});
