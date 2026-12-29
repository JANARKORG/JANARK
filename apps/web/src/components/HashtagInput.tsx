"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  normalizeHashtag,
  parseHashtags,
} from "@/lib/hashtags";

type Suggestion = { tag: string; count: number };

type Props = {
  value: string[];
  onChange: (tags: string[]) => void;
  /** Required for memes */
  required?: boolean;
  max?: number;
  label?: string;
  hint?: string;
  placeholder?: string;
  className?: string;
};

/**
 * Hashtag field: chips, typeahead, and #tag paste support.
 */
export function HashtagInput({
  value,
  onChange,
  required,
  max = 12,
  label = "Hashtags",
  hint = "Add topics or type #tag in your post — tap suggestions to add.",
  placeholder = "#janark #roads #water",
  className = "",
}: Props) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");
  const [results, setResults] = useState<{ query: string; items: Suggestion[] } | null>(null);
  const [active, setActive] = useState(-1);
  const query = draft.replace(/^#/, "").trim();
  const suggestions = results?.query === query ? results.items : [];
  const [open, setOpen] = useState(false);
  const expanded = open && suggestions.length > 0;
  const busy = open && !!query && results?.query !== query;
  const highlighted = expanded ? suggestions[active] : undefined;

  const addTag = useCallback(
    (raw: string) => {
      const n = normalizeHashtag(raw);
      if (!n) return;
      if (value.includes(n)) {
        setDraft("");
        return;
      }
      if (value.length >= max) return;
      onChange([...value, n]);
      setDraft("");
      setOpen(false);
    },
    [max, onChange, value],
  );

  const addMany = useCallback(
    (raw: string) => {
      const next = parseHashtags([...value, ...raw.split(/[\s,]+/)], max);
      onChange(next);
      setDraft("");
      setOpen(false);
    },
    [max, onChange, value],
  );

  const removeTag = useCallback(
    (tag: string) => {
      onChange(value.filter((t) => t !== tag));
    },
    [onChange, value],
  );

  useEffect(() => {
    if (!query || !open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/hashtags?q=" + encodeURIComponent(query), {
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        const items = (data.hashtags as Suggestion[])
          .filter(s => typeof s?.tag === "string" && !value.includes(s.tag)).slice(0, 8);
        if (!controller.signal.aborted) setResults({query, items});
      } catch {
        if (!controller.signal.aborted) setResults({query, items: []});
      }
    }, 180);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, value, open]);

  useEffect(() => {
    if (highlighted) document.getElementById(listId + "-" + active)?.scrollIntoView({block:"nearest"});
  }, [highlighted, listId, active]);

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!suggestions.length) return;
      e.preventDefault();
      setOpen(true);
      const n = suggestions.length;
      setActive(e.key === "ArrowDown" ? (active + 1) % n : active <= 0 ? n - 1 : active - 1);
      return;
    }
    if (e.key === "Enter" || e.key === "," || e.key === " " || e.key === "Tab") {
      if (draft.trim()) {
        if (e.key !== "Tab") e.preventDefault();
        if (highlighted && e.key === "Enter") addTag(highlighted.tag);
        else addMany(draft);
      }
    } else if (e.key === "Backspace" && !draft && value.length > 0) {
      removeTag(value[value.length - 1]!);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className={`relative block ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">
          {label}
          {required ? (
            <span className="ml-1 font-normal normal-case text-danger">
              required
            </span>
          ) : (
            <span className="ml-1 font-normal normal-case text-muted">
              optional
            </span>
          )}
        </span>
        <span className="text-[11px] tabular-nums text-muted">
          {value.length}/{max}
        </span>
      </div>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}

      <div className="mt-1.5 flex min-h-11 flex-wrap items-center gap-1.5 border border-line bg-white px-2 py-1.5 focus-within:border-amber">
        {value.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => removeTag(tag)}
            className="inline-flex items-center gap-1 rounded-sm bg-sand/80 px-2 py-0.5 text-sm text-navy hover:bg-sand"
            title={`Remove #${tag}`}
          >
            #{tag}
            <span className="text-muted" aria-hidden>
              ×
            </span>
          </button>
        ))}
        <input
          value={draft}
          role="combobox"
          aria-label={label}
          aria-activedescendant={highlighted ? listId + "-" + active : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => { setOpen(false); setActive(-1); }}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text");
            if (text.includes("#") || /[\s,]/.test(text)) {
              e.preventDefault();
              addMany(`${draft} ${text}`);
            }
          }}
          placeholder={value.length === 0 ? placeholder : "Add another…"}
          className="min-w-[8rem] flex-1 bg-transparent py-1 text-sm text-navy outline-none"
          aria-autocomplete="list"
          aria-controls={expanded ? listId : undefined}
          aria-expanded={expanded}
          autoComplete="off"
          inputMode="text"
        />
      </div>

      {expanded ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Suggested hashtags"
          className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto border border-line bg-white py-1 shadow-lg"
        >
          {suggestions.map((s, index) => (
            <li
              key={s.tag}
              id={listId + "-" + index}
              role="option"
              aria-selected={active === index}
              className="flex cursor-pointer items-center justify-between px-3 py-2 text-sm text-navy hover:bg-cream aria-selected:bg-cream"
              onMouseDown={event => event.preventDefault()}
              onClick={() => addTag(s.tag)}
            >
                <span className="text-link">#{s.tag}</span>
                {s.count > 0 ? (
                  <span className="text-[11px] tabular-nums text-muted">
                    {s.count}
                  </span>
                ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {busy && draft ? (
        <p className="mt-1 text-[11px] text-muted">Searching topics…</p>
      ) : null}
    </div>
  );
}
