"use client";

import { useEffect, useRef, useState } from "react";

import { buttonStyles } from "@/components/ui/button";
import { CREDITS, loadPolarity } from "@/lib/text-data";
import { correct, fitTextClassifier, polaritySplit, predictions, type PolarityData } from "@/lib/text-classifier";
import { codePoints, fixCp1252, isNegation, nfkc, type Pipeline, porterStem, STOP_WORDS, stripAccents, words } from "@/lib/text";

import { Checkbox, pct, Stats, Verdict } from "./lab-ui";
import { LoadStatus, TextCredit, TokenChips, useLoaded } from "./use-text-data";

/*
 * "Text preprocessing": switch each cleaning step on and off and watch the characters and tokens
 * change, then train the same classifier with and without stop-word removal and see what that does
 * to the predictions.
 */

const STEPS: [keyof Pipeline, string, string][] = [
  ["fixEncoding", "Repair Windows-1252 characters", "Turns invisible control characters (U+0080–U+009F) back into the dashes and quotes they were meant to be."],
  ["nfkc", "Unicode NFKC normalisation", "Folds look-alike characters (ligatures, full-width letters) into one standard form."],
  ["lowercase", "Lowercase", "“Film” and “film” become the same token."],
  ["stripAccents", "Strip accents", "“café” becomes “cafe”."],
  ["removeStopWords", "Remove stop words", "Drops the 318 common words on scikit-learn's English list, including “not”, “no” and “never”."],
  ["keepNegations", "…but keep negations", "Only matters with stop-word removal on: keeps “not”, “no”, “never” and words ending in “n't”."],
  ["stem", "Porter stemming", "Cuts words back to a stem: “acting” and “acted” both become “act”."],
];

const PRESETS: [string, string][] = [
  ["From the data: broken dash", "it's not life-affirming \u0097 its vulgar and mean , but i liked it ."],
  ["Typed: ligature, accents, full-width", "The ﬁlm's naïve café scene is ＦＵＮ — 10/10."],
  ["Typed: negation", "This is not a good film, and I would never watch it again."],
];

const NONE: Pipeline = { fixEncoding: false, nfkc: false, lowercase: false, stripAccents: false, removeStopWords: false, keepNegations: false, stem: false };

function characterSteps(text: string, p: Pipeline) {
  let t = text;
  if (p.fixEncoding) t = fixCp1252(t);
  if (p.nfkc) t = nfkc(t);
  if (p.lowercase) t = t.toLowerCase();
  if (p.stripAccents) t = stripAccents(t);
  return t;
}

/** Show control characters, which would otherwise be invisible, as their code point. */
const showControls = (s: string) => s.replace(/[\u0000-\u001f\u007f-\u009f]/g, (c) => `⟨${codePoints(c)[0]}⟩`);

interface Comparison {
  correct: { raw: number; stop: number; keep: number };
  total: number;
  removedShare: number;
  flips: number;
  fixed: number;
  examples: { text: string; truth: number; before: number; after: number }[];
}

function PipelinePanel() {
  const [text, setText] = useState(PRESETS[0][1]);
  const [p, setP] = useState<Pipeline>(NONE);
  const cleaned = characterSteps(text, p);
  const before = words(cleaned);
  const removed = (w: string) => p.removeStopWords && STOP_WORDS.has(w.toLowerCase()) && !(p.keepNegations && isNegation(w.toLowerCase()));
  const kept = before.filter((w) => !removed(w));
  const final = p.stem ? kept.map(porterStem) : kept;
  const unusual = [...new Set(Array.from(text).filter((c) => c.codePointAt(0)! > 127))];

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-panel border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(([label, t]) => (
            <button key={label} type="button" aria-pressed={text === t} onClick={() => setText(t)} className={buttonStyles(text === t ? "primary" : "secondary", "px-3 py-1.5 text-sm")}>
              {label}
            </button>
          ))}
        </div>
        <label className="block text-sm font-semibold" htmlFor="prep-text">
          Text (edit it)
        </label>
        <textarea
          id="prep-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          className="w-full rounded-control border border-line-strong bg-surface p-2 font-mono text-sm"
        />
        <fieldset className="grid gap-3 @2xl:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Steps, applied in this order</legend>
          {STEPS.map(([k, label, help]) => (
            <Checkbox key={k} checked={p[k]} onChange={(v) => setP((old) => ({ ...old, [k]: v }))} label={label} help={help} />
          ))}
        </fieldset>
      </div>

      <div className="grid gap-6 @4xl:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <p className="text-sm font-semibold">Text after the character steps</p>
          <p className="rounded-panel border border-line bg-sunken p-3 font-mono text-sm [overflow-wrap:anywhere]">{showControls(cleaned)}</p>
          <p className="text-sm font-semibold">
            Tokens: {final.length} kept of {before.length}
          </p>
          <TokenChips tokens={before.map((w) => (removed(w) || !p.stem ? w : porterStem(w)))} label="Tokens" mark={(w, i) => (removed(before[i]) ? "removed" : null)} />
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-sm font-semibold">Characters outside plain ASCII in the original text</p>
          {unusual.length ? (
            <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="Characters outside plain ASCII">
              <table className="w-full min-w-[16rem] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line text-left">
                    <th scope="col" className="px-3 py-2 font-semibold">
                      Character
                    </th>
                    <th scope="col" className="px-3 py-2 font-semibold">
                      Code point
                    </th>
                    <th scope="col" className="px-3 py-2 font-semibold">
                      After the steps
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {unusual.map((c) => {
                    const after = characterSteps(c, p);
                    return (
                      <tr key={c} className="border-b border-line last:border-0">
                        <td className="px-3 py-2 font-mono">{/[\u0080-\u009f]/.test(c) ? "(invisible)" : c}</td>
                        <td className="px-3 py-2 font-mono">{codePoints(c)[0]}</td>
                        <td className="px-3 py-2 font-mono">
                          {after === c ? "unchanged" : `${showControls(after)} (${codePoints(after).join(" ")})`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-fg-muted">None: every character is plain ASCII.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function StopWordExperiment({ d }: { d: PolarityData }) {
  const [result, setResult] = useState<Comparison | null>(null);
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const run = () => {
    setBusy(true);
    setTimeout(() => {
      if (!live.current) return;
      const { labels, train, test } = polaritySplit(d);
      const tr = train.map((i) => d.sentences[i]);
      const te = test.map((i) => d.sentences[i]);
      const yTr = train.map((i) => labels[i]);
      const yTe = test.map((i) => labels[i]);
      const stop = (s: string) => words(s).filter((w) => !STOP_WORDS.has(w));
      const keep = (s: string) => words(s).filter((w) => !STOP_WORDS.has(w) || isNegation(w));
      const raw = predictions(fitTextClassifier(tr, yTr, { tokenize: words }).scores(te));
      const st = predictions(fitTextClassifier(tr, yTr, { tokenize: stop }).scores(te));
      const kp = predictions(fitTextClassifier(tr, yTr, { tokenize: keep }).scores(te));
      const all = te.reduce((a, s) => a + words(s).length, 0);
      const gone = te.reduce((a, s) => a + words(s).length - stop(s).length, 0);
      const flips = raw.map((v, k) => (v !== st[k] ? k : -1)).filter((k) => k >= 0);
      const examples = flips
        .filter((k) => words(te[k]).some(isNegation) && te[k].length < 120)
        .slice(0, 6)
        .map((k) => ({ text: te[k], truth: yTe[k], before: raw[k], after: st[k] }));
      if (!live.current) return;
      setResult({
        correct: { raw: correct(raw, yTe), stop: correct(st, yTe), keep: correct(kp, yTe) },
        total: te.length,
        removedShare: gone / all,
        flips: flips.length,
        fixed: flips.filter((k) => st[k] === yTe[k]).length,
        examples,
      });
      setBusy(false);
    }, 30);
  };

  const label = (v: number) => (v ? "positive" : "negative");
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={run} disabled={busy || !!result} className={buttonStyles("primary", "px-4 py-2")}>
          {busy ? "Training…" : result ? "Trained" : "Train the three classifiers"}
        </button>
        <p className="text-sm text-fg-muted" aria-live="polite">
          {busy ? "Training three logistic regressions on 8,530 sentences (a second or two)…" : "Same data, same model, same settings; only the tokens differ."}
        </p>
      </div>
      {result ? (
        <>
          <Stats
            columns={4}
            items={[
              ["Tokens removed by the stop list", pct(result.removedShare)],
              ["Keep every word", `${pct(result.correct.raw / result.total)}`],
              ["Remove stop words", `${pct(result.correct.stop / result.total)}`],
              ["Remove, but keep negations", `${pct(result.correct.keep / result.total)}`],
            ]}
          />
          <Verdict tone="warn" title={`The averages barely move, but ${result.flips} of ${result.total} predictions changed`}>
            Removing stop words threw away {pct(result.removedShare)} of the tokens and changed the test accuracy by{" "}
            {(((result.correct.stop - result.correct.raw) / result.total) * 100).toFixed(1)} points. Underneath, {result.flips} sentences got a different
            answer: {result.fixed} were fixed and {result.flips - result.fixed} were broken. A single accuracy figure hides that churn.
          </Verdict>
          {result.examples.length ? (
            <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="Flipped test sentences">
              <table className="w-full min-w-[30rem] border-collapse text-sm">
                <caption className="px-3 pt-3 text-left font-semibold">Test sentences with a negation whose prediction flipped</caption>
                <thead>
                  <tr className="border-b border-line text-left">
                    <th scope="col" className="px-3 py-2 font-semibold">
                      Sentence
                    </th>
                    <th scope="col" className="px-3 py-2 font-semibold">
                      True label
                    </th>
                    <th scope="col" className="px-3 py-2 font-semibold">
                      All words
                    </th>
                    <th scope="col" className="px-3 py-2 font-semibold">
                      Stop words removed
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result.examples.map((e) => (
                    <tr key={e.text} className="border-b border-line align-top last:border-0">
                      <td className="px-3 py-2">{showControls(e.text)}</td>
                      <td className="px-3 py-2">{label(e.truth)}</td>
                      <td className="px-3 py-2">
                        {label(e.before)} {e.before === e.truth ? "✓" : "✗"}
                      </td>
                      <td className="px-3 py-2">
                        {label(e.after)} {e.after === e.truth ? "✓" : "✗"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function PreprocessingLab() {
  const { data, error, retry } = useLoaded(loadPolarity);
  return (
    <div className="@container space-y-10">
      <section className="space-y-4" aria-labelledby="prep-a">
        <h3 id="prep-a" className="text-lg font-semibold">
          1. Build a cleaning pipeline
        </h3>
        <PipelinePanel />
      </section>
      <section className="space-y-4" aria-labelledby="prep-b">
        <h3 id="prep-b" className="text-lg font-semibold">
          2. Does removing stop words help a sentiment classifier?
        </h3>
        <p className="text-sm text-fg-muted">
          A TF-IDF logistic regression is trained on the 8,530 training sentences of Sentence Polarity and tested on the other 2,132, once with every word,
          once with scikit-learn&rsquo;s stop words removed, and once with them removed except for negations.
        </p>
        {data ? <StopWordExperiment d={data} /> : <LoadStatus error={error} retry={retry} what="10,662 movie-review sentences" />}
      </section>
      <TextCredit items={[CREDITS.polarity]} />
    </div>
  );
}
