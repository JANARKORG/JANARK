import { after } from "next/server";
import { prisma } from "./db";
import { drain } from "./outbox";
import { projectCivic } from "./project-civic";

export function scheduleProjections() {
  after(async () => {
    const result = await drain(prisma, projectCivic);
    if (result.failed) console.error("[projections] retry scheduled", result.failed);
  });
}
