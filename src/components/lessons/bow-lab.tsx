"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { buttonStyles } from "@/components/ui/button";
import { countRows, fitFeatures, fitIdf, type SparseRow, tfidfRows, topTerms } from "@/lib/bow";
import { cosine } from "@/lib/embeddings";
import { correct, fitTextClassifier, polaritySplit, predictions, type PolarityData, type Weighting } from "@/lib/text-classifier";
import { CREDITS, loadPolarity } from "@/lib/text-data";
import { words } from "@/lib/text";

import { Checkbox, pct, Segmented, Verdict } from "./lab-ui";
import { LoadStatus, TextCredit, useLoaded } from "./use-text-data";

/*
 * "Word and sentence representations": sentences as bag-of-words vectors (counts, presence,
 * TF-IDF), a logistic regression trained on them in the browser, and what such a vector cannot see.
 */

const DOCS = ["a good film", "a good film with a good cast", "not a good film", "a bad film"];
const WEIGHTS: [Weighting, string][] = [
  ["counts", "Counts"],
  ["binary", "Present or not"],
  ["tfidf", "TF-IDF"],
];

function dense(r: SparseRow, n: number) {
  const v = new Array<number>(n).fill(0);
  r.idx.forEach((j, k) => (v[j] = r.val[k]));
  return v;
}

function Matrix() {
  const [w, setW] = useState<Weighting>("counts");
  const toks = DOCS.map(words);
  const f = fitFeatures(toks, { binary: w === "binary" });
  let rows = countRows(toks, f);
  if (w === "tfidf") rows = tfidfRows(rows, fitIdf(rows, f.terms.length));
  const vecs = rows.map((r) => dense(r, f.terms.length));
  return (
    <div className="space-y-4">
      <Segmented legend="Each cell holds" value={w} onChange={setW} options={WEIGHTS} />
      <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="Document–term matrix">
        <table className="w-full min-w-[26rem] border-collapse text-sm tabular-nums">
          <caption className="px-3 pt-3 text-left font-semibold">Four invented sentences as a document–term matrix</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Sentence
              </th>
              {f.terms.map((t) => (
                <th key={t} scope="col" className="px-2 py-2 text-right font-mono font-semibold">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DOCS.map((doc, i) => (
              <tr key={doc} className="border-b border-line last:border-0">
                <th scope="row" className="px-3 py-2 text-left font-normal">
                  {doc}
                </th>
                {vecs[i].map((v, j) => (
                  <td key={j} className={v ? "px-2 py-2 text-right font-mono" : "px-2 py-2 text-right font-mono text-fg-faint"}>
                    {w === "tfidf" ? v.toFixed(2) : v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-fg-muted">
        Cosine similarity between “{DOCS[0]}” and “{DOCS[2]}”: <span className="font-mono">{cosine(vecs[0], vecs[2]).toFixed(2)}</span>. One small word
        reverses the meaning, but the vectors are close.{" "}
        {w === "tfidf"
          ? "TF-IDF shrinks words that are in every sentence (“a”, “film”) and boosts rarer ones; each row is scaled to length 1."
          : w === "binary"
            ? "“good” counts once in the second sentence, however often it appears."
            : "“good” counts twice in the second sentence."}
      </p>
    </div>
  );
}

interface Run {
  key: string;
  label: string;
  correct: number;
  total: number;
  features: number;
  top: ReturnType<typeof topTerms>;
  scorer: (t: string[]) => number[];
}

function Trainer({ d }: { d: PolarityData }) {
  const [w, setW] = useState<Weighting>("tfidf");
  const [bigrams, setBigrams] = useState(false);
  const [runs, setRuns] = useState<Run[]>([]);
  const [busy, setBusy] = useState(false);
  const [a, setA] = useState("the film is not good , it is bad");
  const [b, setB] = useState("the film is not bad , it is good");
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const split = useMemo(() => polaritySplit(d), [d]);
  const key = `${w}:${bigrams}`;
  const last = runs.find((r) => r.key === key) ?? null;

  const train = () => {
    setBusy(true);
    setTimeout(() => {
      if (!live.current) return;
      const { labels, train, test } = split;
      const m = fitTextClassifier(
        train.map((i) => d.sentences[i]),
        train.map((i) => labels[i]),
        { tokenize: words, weighting: w, ...(bigrams ? { ngramRange: [1, 2] as [number, number], minDf: 2 } : {}) },
      );
      const ok = correct(predictions(m.scores(test.map((i) => d.sentences[i]))), test.map((i) => labels[i]));
      if (!live.current) return;
      setRuns((r) => [
        ...r.filter((x) => x.key !== key),
        {
          key,
          label: `${WEIGHTS.find(([k]) => k === w)![1]}${bigrams ? " + word pairs" : ""}`,
          correct: ok,
          total: test.length,
          features: m.features.terms.length,
          top: topTerms(m.model, m.features.terms, 10),
          scorer: m.scores,
        },
      ]);
      setBusy(false);
    }, 30);
  };

  const scores = last ? last.scorer([a, b]) : null;
  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-panel border border-line bg-surface p-4 sm:p-5">
        <Segmented legend="Features" value={w} onChange={setW} options={WEIGHTS} />
        <Checkbox checked={bigrams} onChange={setBigrams} label="Add word pairs (bigrams)" help="Pairs such as “not good”, kept if they occur in at least 2 training sentences." />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={train} disabled={busy || !!last} className={buttonStyles("primary", "px-4 py-2")}>
            {busy ? "Training…" : last ? "Trained" : "Train on 8,530 sentences"}
          </button>
          <p className="text-sm text-fg-muted" aria-live="polite">
            {busy ? "Fitting logistic regression (200 Adam steps)…" : "Logistic regression, L2 penalty 0.0001, tested on the 2,132 held-out sentences."}
          </p>
        </div>
      </div>

      {runs.length ? (
        <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="Models trained so far">
          <table className="w-full min-w-[22rem] border-collapse text-sm tabular-nums">
            <caption className="px-3 pt-3 text-left font-semibold">Everything you have trained</caption>
            <thead>
              <tr className="border-b border-line text-left">
                <th scope="col" className="px-3 py-2 font-semibold">
                  Features
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  Vocabulary
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  Test accuracy
                </th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.key} className="border-b border-line last:border-0">
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    {r.label}
                  </th>
                  <td className="px-3 py-2 text-right font-mono">{r.features.toLocaleString("en")}</td>
                  <td className="px-3 py-2 text-right font-mono">
                    {pct(r.correct / r.total)} ({r.correct.toLocaleString("en")})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {runs.length > 1 ? (
        <p className="text-sm text-fg-muted">
          With 2,132 test sentences, one point of accuracy is about 21 sentences, and the standard error of an accuracy near 76% is about 0.9 points: a
          difference of one or two points between these models is not clear evidence that one is better.
        </p>
      ) : null}

      {last ? (
        <div className="grid gap-4 @2xl:grid-cols-2">
          {(["positive", "negative"] as const).map((side) => (
            <div key={side} className="min-w-0 rounded-panel border border-line bg-surface p-4">
              <p className="mb-2 text-sm font-semibold">Ten strongest {side} features</p>
              <ol className="flex flex-wrap gap-1 font-mono text-sm">
                {last.top[side].map(([t, v]) => (
                  <li key={t} className="rounded border border-line bg-mist px-1.5 py-0.5">
                    {t} <span className="text-fg-muted">{v.toFixed(1)}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      ) : null}

      <div className="space-y-3 rounded-panel border border-line bg-surface p-4 sm:p-5">
        <p className="text-sm font-semibold">Word order: two sentences with the same words</p>
        {[
          [a, setA, "Sentence A"],
          [b, setB, "Sentence B"],
        ].map(([v, set, label]) => (
          <div key={label as string}>
            <label className="block text-sm text-fg-muted" htmlFor={`bow-${label}`}>
              {label as string}
            </label>
            <input
              id={`bow-${label}`}
              value={v as string}
              onChange={(e) => (set as (s: string) => void)(e.target.value)}
              className="w-full rounded-control border border-line-strong bg-surface p-2 font-mono text-sm"
            />
          </div>
        ))}
        {scores ? (
          <Verdict tone={Math.abs(scores[0] - scores[1]) < 1e-9 ? "warn" : "neutral"} title={Math.abs(scores[0] - scores[1]) < 1e-9 ? "Identical scores" : "Different scores"}>
            Model score (above 0 means positive): A {scores[0].toFixed(3)}, B {scores[1].toFixed(3)}.{" "}
            {Math.abs(scores[0] - scores[1]) < 1e-9
              ? "Single words cannot tell these apart: both sentences have exactly the same bag of words."
              : bigrams
                ? "Word pairs such as “not good” and “not bad” give the model a little word order. Check whether the scores now point the right way."
                : "The bags differ, so the scores do too."}
          </Verdict>
        ) : (
          <p className="text-sm text-fg-muted">Train a model above to score these sentences.</p>
        )}
      </div>
    </div>
  );
}

export function BowLab() {
  const { data, error, retry } = useLoaded(loadPolarity);
  return (
    <div className="@container space-y-10">
      <section className="space-y-4" aria-labelledby="bow-a">
        <h3 id="bow-a" className="text-lg font-semibold">
          1. Sentences as vectors
        </h3>
        <Matrix />
      </section>
      <section className="space-y-4" aria-labelledby="bow-b">
        <h3 id="bow-b" className="text-lg font-semibold">
          2. Train a sentiment classifier on those vectors
        </h3>
        {data ? <Trainer d={data} /> : <LoadStatus error={error} retry={retry} what="10,662 movie-review sentences" />}
      </section>
      <TextCredit items={[CREDITS.polarity, "The four sentences in part 1 are invented examples"]} />
    </div>
  );
}
