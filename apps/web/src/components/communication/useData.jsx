import { useState, useRef, useCallback, useEffect } from "react";
import { useAuth } from "../AuthModal";
import { request } from "./Editor";
export function useData(
  op,
  thread = "",
  before = 0,
  poll = true,
  folder = "",
  query = ""
) {
  const { session } = useAuth();
  const expected = session?.anonId;
  const [stored, set] = useState({});
  const version = useRef(0);
  const load = useCallback(async () => {
    const n = ++version.current;
    try {
      const data = await request({
        op,
        thread,
        before,
        expected,
        folder,
        query,
        ...(op === "inbox" ? { preview: true } : {}),
      });
      if (n === version.current)
        set((prev) => {
          // Keep the visible tail as new messages move the pagination boundary.
          if (
            op === "thread" &&
            prev.key === load &&
            prev.data &&
            data.older &&
            prev.data.items.some((m) => m.seq === data.items[0]?.seq)
          ) {
            return {
              key: load,
              data: {
                ...data,
                items: [
                  ...prev.data.items.filter((m) => m.seq < data.items[0].seq),
                  ...data.items,
                ],
              },
            };
          }
          return { data, key: load };
        });
    } catch (e) {
      if (n === version.current)
        set((old) => ({
          key: load,
          data:
            old.key === load && (!navigator.onLine || e instanceof TypeError)
              ? old.data
              : undefined,
          error: navigator.onLine ? e.message : "Offline",
        }));
    }
  }, [op, thread, before, expected, folder, query]);
  const state = stored.key === load ? stored : {};
  const auto = poll && state.data?.polling !== false;
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const start = setTimeout(refresh, 0);
    const timer = auto
      ? setInterval(
          refresh,
          op === "thread"
            ? 8000
            : op === "summary" || op === "seat"
            ? 45000
            : 15000
        )
      : null;
    window.addEventListener("offline", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("janark-refresh", refresh);
    return () => {
      window.removeEventListener("offline", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      clearTimeout(start);
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("janark-refresh", refresh);
    };
  }, [auto, load, op]);
  const [error, fail] = useState("");
  async function act(input) {
    fail("");
    try {
      const result = await request({ ...input, expected });
      window.dispatchEvent(new Event("janark-refresh"));
      return result;
    } catch (e) {
      fail(e.message);
      return null;
    }
  }
  const status = state.error ? (
    <button className="chip" onClick={load}>
      Retry · {state.error}
    </button>
  ) : !state.data ? (
    <p role="status">Loading…</p>
  ) : error ? (
    <p role="alert">Could not complete action · {error}</p>
  ) : null;
  return { data: state.data, act, status, load };
}
