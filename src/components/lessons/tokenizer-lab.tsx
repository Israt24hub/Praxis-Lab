"use client";

import { useEffect, useState } from "react";

import { buttonStyles } from "@/components/ui/button";
import { type BpeModel, truncateBpe } from "@/lib/bpe";
import { CREDITS, learnPolarityBpe, loadPolarity, loadWordPiece } from "@/lib/text-data";
import { bpeTokens, type ByteLevelTokenizer, byteLevelTokens, characters, wordPieceTokens, wordsAndPunctuation } from "@/lib/tokenizers";

import { Segmented, Stats, StepSlider } from "./lab-ui";
import { LoadStatus, TextCredit, TokenChips, useLoaded, visible } from "./use-text-data";

/*
 * "Tokenization": the same text through six tokenizers, from whole words to the byte-level BPE
 * vocabularies of GPT-2 and GPT-4, plus our own BPE learned in the browser, merge by merge.
 */

type Kind = "words" | "chars" | "bpe" | "wordpiece" | "gpt2" | "gpt4";
const KINDS: [Kind, string][] = [
  ["words", "Words"],
  ["chars", "Characters"],
  ["bpe", "Our BPE"],
  ["wordpiece", "Our WordPiece"],
  ["gpt2", "GPT-2"],
  ["gpt4", "GPT-4"],
];
const NOTES: Record<Kind, string> = {
  words: "Split on spaces and punctuation. Every new word form needs its own vocabulary entry.",
  chars: "One token per character (spaces included). Nothing is ever unknown, but sequences get long.",
  bpe: "Byte-pair encoding learned here from the 8,530 training sentences (lowercased). “@@” marks a piece that continues into the next one.",
  wordpiece: "BERT-style WordPiece with 4,000 pieces trained on the same sentences. “##” marks a piece that continues a word; [UNK] is a word it cannot spell.",
  gpt2: "GPT-2's byte-level BPE (r50k_base, 50,257 tokens). Case and spaces are kept; a leading space is part of the token.",
  gpt4: "GPT-4's byte-level BPE (cl100k_base, about 100,000 tokens), loaded from the gpt-tokenizer package.",
};
const PRESETS: [string, string][] = [
  ["Plain sentence", "The unbelievably good screenplay made the filmmakers cry."],
  ["Typos and stretching", "sooooo goooood!!! best. film. evar."],
  ["Very long words", "antidisestablishmentarianism and pneumonoultramicroscopicsilicovolcanoconiosis"],
  ["Code", "for (let i = 0; i < n; i++) total += x[i];"],
  ["Accents, emoji, numbers", "naïve café 😀 ½ price on 2026-12-23"],
];
const MERGE_STEPS = [0, 10, 50, 100, 300, 1000, 2000, 3000];

const GPT_LOADERS: Record<"gpt2" | "gpt4", () => Promise<ByteLevelTokenizer>> = {
  gpt2: () => import("gpt-tokenizer/encoding/r50k_base").then((m) => ({ encode: m.encode, decode: m.decode })),
  gpt4: () => import("gpt-tokenizer/encoding/cl100k_base").then((m) => ({ encode: m.encode, decode: m.decode })),
};

export function TokenizerLab() {
  const polarity = useLoaded(loadPolarity);
  const wp = useLoaded(loadWordPiece);
  const [bpe, setBpe] = useState<BpeModel | null>(null);
  const [gpt, setGpt] = useState<Partial<Record<"gpt2" | "gpt4", ByteLevelTokenizer>>>({});
  const [gptState, setGptState] = useState<Partial<Record<"gpt2" | "gpt4", "loading" | "error">>>({});
  const [text, setText] = useState(PRESETS[0][1]);
  const [kind, setKind] = useState<Kind>("bpe");
  const [mergeIdx, setMergeIdx] = useState(MERGE_STEPS.length - 1);

  useEffect(() => {
    if (!polarity.data) return;
    let live = true;
    learnPolarityBpe(polarity.data).then((m) => live && setBpe(m));
    return () => {
      live = false;
    };
  }, [polarity.data]);

  const loadGpt = (k: "gpt2" | "gpt4") => {
    if (gpt[k] || gptState[k] === "loading") return;
    setGptState((s) => ({ ...s, [k]: "loading" }));
    GPT_LOADERS[k]()
      .then((t) => {
        setGpt((g) => ({ ...g, [k]: t }));
        setGptState((s) => ({ ...s, [k]: undefined }));
      })
      .catch(() => setGptState((s) => ({ ...s, [k]: "error" })));
  };

  const merges = MERGE_STEPS[mergeIdx];
  const bpeAt = bpe ? truncateBpe(bpe, merges) : null;

  /** Tokens for any tokenizer, or null while it is not available yet. */
  const tokensFor = (k: Kind): { tokens: string[]; ids?: number[] } | null => {
    if (k === "words") return { tokens: wordsAndPunctuation(text) };
    if (k === "chars") return { tokens: characters(text) };
    if (k === "bpe") return bpeAt ? { tokens: bpeTokens(text, bpeAt) } : null;
    if (k === "wordpiece") return wp.data ? { tokens: wordPieceTokens(text, wp.data) } : null;
    const t = gpt[k];
    if (!t) return null;
    const r = byteLevelTokens(text, t);
    return { tokens: r.groups.map((g) => g.text), ids: r.ids };
  };

  const current = tokensFor(kind);
  const chars = characters(text).length;
  const unknown = current ? current.tokens.filter((t) => t === "[UNK]").length : 0;

  return (
    <div className="@container space-y-8">
      <div className="space-y-4 rounded-panel border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(([label, t]) => (
            <button
              key={label}
              type="button"
              aria-pressed={text === t}
              onClick={() => setText(t)}
              className={buttonStyles(text === t ? "primary" : "secondary", "px-3 py-1.5 text-sm")}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="block text-sm font-semibold" htmlFor="tok-text">
          Text (type anything in English)
        </label>
        <textarea
          id="tok-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          className="w-full rounded-control border border-line-strong bg-surface p-2 font-mono text-sm"
        />
        <Segmented
          legend="Tokenizer"
          value={kind}
          onChange={(k) => {
            setKind(k);
            if (k === "gpt2" || k === "gpt4") loadGpt(k);
          }}
          options={KINDS}
        />
        <p className="text-sm text-fg-muted">{NOTES[kind]}</p>
      </div>

      <div className="space-y-4">
        {current ? (
          <>
            <TokenChips tokens={current.tokens} label={`Tokens from ${KINDS.find(([k]) => k === kind)![1]}`} mark={(t) => (t === "[UNK]" ? "unknown" : null)} />
            {current.ids ? (
              <p className="font-mono text-sm text-fg-muted [overflow-wrap:anywhere]">
                <span className="font-sans font-semibold text-fg">Token IDs: </span>
                {current.ids.join(" ")}
              </p>
            ) : null}
            <Stats
              columns={4}
              items={[
                ["Tokens", String(current.ids?.length ?? current.tokens.length)],
                ["Characters", String(chars)],
                ["Characters per token", ((chars || 0) / Math.max(1, current.ids?.length ?? current.tokens.length)).toFixed(2)],
                ["Unknown ([UNK])", String(unknown)],
              ]}
            />
          </>
        ) : kind === "gpt2" || kind === "gpt4" ? (
          <div role="status" className="rounded-panel border border-line bg-surface p-5 text-sm">
            {gptState[kind] === "error" ? (
              <p>
                Could not load the tokenizer.{" "}
                <button type="button" onClick={() => loadGpt(kind)} className="font-semibold text-primary underline underline-offset-2">
                  Try again
                </button>
              </p>
            ) : (
              <p className="text-fg-muted">Loading the {kind === "gpt2" ? "GPT-2" : "GPT-4"} vocabulary (one to two megabytes, once)…</p>
            )}
          </div>
        ) : kind === "wordpiece" ? (
          <LoadStatus error={wp.error} retry={wp.retry} what="the WordPiece vocabulary" />
        ) : polarity.data ? (
          <p role="status" className="rounded-panel border border-line bg-surface p-5 text-sm text-fg-muted">
            Learning 3,000 BPE merges from the training sentences…
          </p>
        ) : (
          <LoadStatus error={polarity.error} retry={polarity.retry} what="the training sentences" />
        )}
      </div>

      {kind === "bpe" && bpe ? (
        <section className="space-y-4 rounded-panel border border-line bg-surface p-4 sm:p-5" aria-labelledby="tok-merges">
          <h3 id="tok-merges" className="text-lg font-semibold">
            Watch BPE learn
          </h3>
          <StepSlider
            label="Merges learned so far"
            values={MERGE_STEPS}
            index={mergeIdx}
            onChange={setMergeIdx}
            format={(v) => v.toLocaleString("en")}
            help={`Vocabulary: ${(134 + merges).toLocaleString("en")} symbols — the 134 starting characters (with end-of-word variants) plus one new symbol per merge.`}
          />
          {merges ? (
            <div>
              <p className="mb-2 text-sm font-semibold">The {Math.min(8, merges)} most recent merges, with how often the pair occurred when it was chosen</p>
              <ol className="flex flex-wrap gap-2 font-mono text-sm" aria-label="Most recent merges">
                {bpe.merges.slice(Math.max(0, merges - 8), merges).map(([a, b], i) => {
                  const n = Math.max(0, merges - 8) + i;
                  return (
                    <li key={n} className="rounded border border-line bg-mist px-2 py-1">
                      #{n + 1}: {visible(a)} + {visible(b)} → {visible(a + b)}{" "}
                      <span className="text-fg-muted">({bpe.frequencies[n].toLocaleString("en")}×)</span>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-2 text-sm text-fg-muted">“&lt;/w&gt;” marks the end of a word, so “the” at the end of a word and “the” inside “there” stay different.</p>
            </div>
          ) : (
            <p className="text-sm text-fg-muted">No merges yet: every word is spelled out letter by letter.</p>
          )}
        </section>
      ) : null}

      <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="Token counts for every tokenizer">
        <table className="w-full min-w-[22rem] border-collapse text-sm">
          <caption className="px-3 pt-3 text-left font-semibold">The same text through every tokenizer</caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="px-3 py-2 font-semibold">
                Tokenizer
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                Tokens
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                Characters per token
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {KINDS.map(([k, label]) => {
              const r = tokensFor(k);
              const n = r ? (r.ids?.length ?? r.tokens.length) : null;
              return (
                <tr key={k} className="border-b border-line last:border-0">
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    {label}
                    {k === "bpe" ? ` (${merges.toLocaleString("en")} merges)` : ""}
                  </th>
                  <td className="px-3 py-2 text-right font-mono">
                    {n !== null ? (
                      n
                    ) : k === "gpt2" || k === "gpt4" ? (
                      <button type="button" onClick={() => loadGpt(k)} className="font-sans font-semibold text-primary underline underline-offset-2">
                        {gptState[k] === "loading" ? "loading…" : `Load ${label}`}
                      </button>
                    ) : (
                      "…"
                    )}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{n !== null ? (chars / Math.max(1, n)).toFixed(2) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <TextCredit items={[CREDITS.polarity, CREDITS.wordpiece, "GPT-2 and GPT-4 vocabularies from the gpt-tokenizer package (MIT licence)"]} />
    </div>
  );
}
