"use client";

import { useCallback, useEffect, useState } from "react";

/*
 * Loads whatever a Natural Language Processing lab needs (see src/lib/text-data.ts) and shows the
 * same small notices while loading and on failure. `load` must be a stable function (define it
 * outside the component).
 */
export function useLoaded<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    load()
      .then((d) => live && setData(d))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Could not load the data"));
    return () => {
      live = false;
    };
  }, [load, attempt]);
  const retry = useCallback(() => {
    setError(null);
    setAttempt((a) => a + 1);
  }, []);
  return { data, error, retry };
}

export function LoadStatus({ error, retry, what }: { error: string | null; retry: () => void; what: string }) {
  return (
    <div role="status" className="rounded-panel border border-line bg-surface p-5 text-sm">
      {error ? (
        <p>
          {error}.{" "}
          <button type="button" onClick={retry} className="font-semibold text-primary underline underline-offset-2">
            Try again
          </button>
        </p>
      ) : (
        <p className="text-fg-muted">Loading {what}…</p>
      )}
    </div>
  );
}

export function TextCredit({ items }: { items: string[] }) {
  return <p className="text-sm text-fg-faint">{items.join(". ")}.</p>;
}

/** Tokens drawn as small chips, alternating shades so neighbours are easy to tell apart. */
export function TokenChips({ tokens, label, mark }: { tokens: string[]; label: string; mark?: (t: string, i: number) => "removed" | "unknown" | null }) {
  return (
    <ol aria-label={label} className="flex flex-wrap gap-1 font-mono text-sm">
      {tokens.map((t, i) => {
        const m = mark?.(t, i) ?? null;
        return (
          <li
            key={i}
            className={
              m === "removed"
                ? "rounded border border-dashed border-line-strong px-1.5 py-0.5 text-fg-faint line-through"
                : m === "unknown"
                  ? "rounded border border-danger px-1.5 py-0.5 text-danger"
                  : i % 2
                    ? "rounded border border-line bg-mist px-1.5 py-0.5"
                    : "rounded border border-line bg-surface px-1.5 py-0.5"
            }
          >
            {visible(t)}
            {m === "removed" ? <span className="sr-only"> (removed)</span> : m === "unknown" ? <span className="sr-only"> (unknown)</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

/** Make spaces and empty strings visible inside a token chip. */
export const visible = (t: string) => (t === "" ? "∅" : t.replace(/ /g, "␣").replace(/\n/g, "⏎"));
