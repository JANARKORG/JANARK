import policy from "../../../../config/policy/petitions.v1.json";

// Version 1 allows voluntary closure only. Delivery and outcome claims require review.
if (policy.version !== 1 || policy.initial !== "open" ||
    policy.signature.to !== "gathering" || policy.ownerClose.to !== "closed" ||
    policy.unsignedChanges.some(s => s !== policy.initial) ||
    [...policy.signature.from, ...policy.ownerClose.from].some(s => !["open", "gathering"].includes(s))) {
  throw new Error("Unsupported petition lifecycle policy");
}

export const petitions = policy;
