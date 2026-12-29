const prefix = "janark:draft:v2:";
export const sessionEnded = "janark:session-ended";
export const sessionVerified = "janark:session-verified";

export function draftKey(name: string, owner: string | null) {
  return prefix + (owner ? "account:" + encodeURIComponent(owner) : "guest") + ":" + name;
}

export function clearTabDrafts() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch { /* Storage may be disabled. Mounted forms are reset separately. */ }
}
