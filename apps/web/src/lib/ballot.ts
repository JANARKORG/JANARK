import policy from "../../../../config/ballots.v1.json";

export const LIKERT = policy.likert;

export function validOptions(value: unknown): value is string[] {
  return Array.isArray(value) && value.length >= policy.minimumOptions &&
    value.every((v) => typeof v === "string" && v.trim() !== "" &&
      v.trim() === v && !Object.hasOwn(Object.prototype, v)) &&
    new Set(value).size === value.length;
}

type Ballot = { voteType: string; options: string | null };

export function ballotOptions(proposal: Ballot): string[] {
  if (proposal.voteType === "likert") return LIKERT.map(o => o.value);
  if (!["checklist", "preference"].includes(proposal.voteType) || !proposal.options) return [];
  try {
    const options: unknown = JSON.parse(proposal.options);
    return validOptions(options) ? options : [];
  } catch {
    return [];
  }
}

export function ballotChoice(proposal: Ballot, choice: unknown) {
  return validate(proposal, choice, ballotOptions(proposal));
}

function validate(proposal: Ballot, choice: unknown, options: string[]): string | string[] | null {
  if (!options.length) return null;
  if (proposal.voteType === "likert") {
    return typeof choice === "string" && options.includes(choice) ? choice : null;
  }
  if (proposal.voteType === "preference") {
    // Older mobile clients sent an array. Never infer intent from a ranked list.
    const selected = Array.isArray(choice) && choice.length === 1 ? choice[0] : choice;
    return typeof selected === "string" && options.includes(selected) ? selected : null;
  }
  if (proposal.voteType !== "checklist" || !Array.isArray(choice) ||
      choice.length < policy.minimumSelections || choice.length > options.length ||
      new Set(choice).size !== choice.length ||
      !choice.every((v) => typeof v === "string" && options.includes(v))) return null;
  return choice;
}

// Vote.choice is JSON. Never infer an option from malformed text or a ranked list.
export function storedChoice(proposal: Ballot, raw: string, options = ballotOptions(proposal)) {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  return validate(proposal, value, options);
}

export function tallyBallots(proposal: Ballot, rows: readonly { choice: string }[]) {
  const options = ballotOptions(proposal);
  const counts = new Map(options.map(option => [option, 0]));
  let liveVotes = 0;
  for (const row of rows) {
    const choice = storedChoice(proposal, row.choice, options);
    if (choice === null) continue;
    liveVotes++;
    for (const option of Array.isArray(choice) ? choice : [choice]) {
      counts.set(option, (counts.get(option) ?? 0) + 1);
    }
  }
  const results = liveVotes ? Object.fromEntries(
    Array.from(counts, ([option, count]) => [option, Math.round(100 * count / liveVotes)]),
  ) : null;
  return { liveVotes, results, excludedVotes: rows.length - liveVotes };
}
