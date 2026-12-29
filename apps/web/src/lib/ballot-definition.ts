import { capabilities } from "./capabilities";
import policy from "../../../../config/ballots.v1.json";
import type { BallotDefinition, Prisma } from "@/generated/prisma/client";
import { ballotOptions } from "./ballot";

type Definition = Omit<BallotDefinition, "proposalId">;
type Poll = { id: string; voteType: string; options: string | null };

function utc(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  const iso = new Date(time).toISOString();
  const canonical = value.includes(".") ? value : value.slice(0, -1) + ".000Z";
  return iso === canonical ? iso : null;
}

export function publication(input: Record<string, unknown>, now = new Date()): Definition | null {
  const opensAt = input.opensAt === undefined ? now.toISOString() : utc(input.opensAt);
  const closesAt = input.closesAt == null ? null : utc(input.closesAt);
  if (!opensAt || (input.closesAt != null && !closesAt) ||
      (closesAt && (closesAt <= opensAt || closesAt <= now.toISOString())) ||
      (input.eligibility !== undefined && input.eligibility !== policy.eligibility)) return null;
  return { opensAt, closesAt, eligibility: policy.eligibility,
    policyVersion: policy.version, policyJson: JSON.stringify(policy) };
}

export function ballotState(def: Definition | null, now = new Date()) {
  if (!def || def.policyVersion !== policy.version || def.policyJson !== JSON.stringify(policy) ||
      def.eligibility !== "verified_phone" || utc(def.opensAt) !== def.opensAt ||
      (def.closesAt !== null && (utc(def.closesAt) !== def.closesAt || def.closesAt <= def.opensAt))) return "review";
  const at = now.toISOString();
  if (at < def.opensAt) return "scheduled";
  return def.closesAt && at >= def.closesAt ? "closed" : "open";
}

export function publicBallot(poll: Poll, def: Definition | null) {
  const values = ballotOptions(poll);
  const state = values.length ? ballotState(def) : "review";
  if (!def || state === "review") return { state: "review" as const };
  return {
    state: state === "open" && !capabilities().features.voting ? "paused" : state,
    definitionId: poll.id + ":" + def.policyVersion, policyVersion: def.policyVersion,
    eligibility: def.eligibility, opensAt: def.opensAt, closesAt: def.closesAt,
    minimumSelections: poll.voteType === "checklist" ? policy.minimumSelections : 1,
    maximumSelections: poll.voteType === "checklist" ? values.length : 1,
    options: values.map((value, index) => ({ id: poll.id + ":" + index, value })),
  };
}

// During rollout the old database and a cached dev client can still serve read-only results.
export async function definitionsAvailable(db: Prisma.TransactionClient) {
  if (!db.ballotDefinition) return false;
  const rows = await db.$queryRaw`SELECT 1 FROM sqlite_schema WHERE type='table' AND name='BallotDefinition'`;
  return Array.isArray(rows) && rows.length > 0;
}
