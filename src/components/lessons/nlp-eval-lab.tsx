"use client";

import { useEffect, useMemo, useState } from "react";

import { binaryReport, CANDIDATES, REFERENCE, rougeL, rougeN, sentenceBleu } from "@/lib/nlp-metrics";
import { fitTextClassifier, polaritySplit, type PolarityData } from "@/lib/text-classifier";
import { CREDITS, loadPolarity, loadProducts, type ProductReviews } from "@/lib/text-data";
import { isNegation, words } from "@/lib/text";

import { Checkbox, pct, Stats, StepSlider, Verdict } from "./lab-ui";
import { LoadStatus, TextCredit, useLoaded } from "./use-text-data";

/*
 * "NLP evaluation and practical applications": one TF-IDF sentiment classifier, trained in the
 * browser, examined with a threshold, a confusion matrix, per-class scores, rare positives, slices
 * and a new domain; then BLEU and ROUGE on candidate sentences.
 */

const THRESHOLDS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

interface Trained {
  probTest: number[];
  yTest: number[];
  testText: string[];
  scorer: (s: string[]) => number[];
}

function Th({ children, right }: { children: React.ReactNode; right?: boolean }) {
  return (
    <th scope="col" className={right ? "px-3 py-2 text-right font-semibold" : "px-3 py-2 text-left font-semibold"}>
      {children}
    </th>
  );
}

function Classification({ t, products, probProducts }: { t: Trained; products: ProductReviews | null; probProducts: number[] | null }) {
  const [thIdx, setThIdx] = useState(4);
  const [rare, setRare] = useState(false);
  const th = THRESHOLDS[thIdx];

  // Rare positives: keep every negative test sentence and only the first ninth of the positives.
  const keep = useMemo(() => {
    if (!rare) return t.yTest.map(() => true);
    let seen = 0;
    const nPos = t.yTest.filter(Boolean).length;
    return t.yTest.map((y) => (y ? seen++ < Math.round(nPos / 9) : true));
  }, [rare, t.yTest]);
  const y = t.yTest.filter((_, i) => keep[i]);
  const pred = t.probTest.filter((_, i) => keep[i]).map((p) => (p >= th ? 1 : 0));
  const r = binaryReport(y, pred);
  const allNeg = y.filter((v) => !v).length / y.length;

  const slices: [string, (s: string) => boolean][] = [
    ["All test sentences", () => true],
    ["With a negation (not, no, never, …n't)", (s) => words(s).some(isNegation)],
    ["Without a negation", (s) => !words(s).some(isNegation)],
    ["Short (up to 10 words)", (s) => words(s).length <= 10],
    ["Medium (11–25 words)", (s) => words(s).length > 10 && words(s).length <= 25],
    ["Long (over 25 words)", (s) => words(s).length > 25],
  ];
  const at05 = t.probTest.map((p) => (p >= 0.5 ? 1 : 0));

  return (
    <div className="space-y-8">
      <div className="space-y-4 rounded-panel border border-line bg-surface p-4 sm:p-5">
        <StepSlider label="Call a sentence positive when P(positive) is at least" values={THRESHOLDS} index={thIdx} onChange={setThIdx} format={(v) => v.toFixed(1)} />
        <Checkbox checked={rare} onChange={setRare} label="Make positives rare" help="Keep every negative test sentence but only one positive in nine, as if positive reviews were uncommon." />
      </div>
      <div className="grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="Confusion matrix">
          <table className="w-full min-w-[17rem] border-collapse text-sm tabular-nums">
            <caption className="px-3 pt-3 text-left font-semibold">Confusion matrix ({y.length.toLocaleString("en")} sentences)</caption>
            <thead>
              <tr className="border-b border-line">
                <td />
                <Th right>Predicted negative</Th>
                <Th right>Predicted positive</Th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-line">
                <th scope="row" className="px-3 py-2 text-left font-semibold">
                  Truly negative
                </th>
                <td className="px-3 py-2 text-right font-mono">{r.tn} TN</td>
                <td className="px-3 py-2 text-right font-mono">{r.fp} FP</td>
              </tr>
              <tr>
                <th scope="row" className="px-3 py-2 text-left font-semibold">
                  Truly positive
                </th>
                <td className="px-3 py-2 text-right font-mono">{r.fn} FN</td>
                <td className="px-3 py-2 text-right font-mono">{r.tp} TP</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="Scores per class">
          <table className="w-full min-w-[20rem] border-collapse text-sm tabular-nums">
            <caption className="px-3 pt-3 text-left font-semibold">Scores per class</caption>
            <thead>
              <tr className="border-b border-line">
                <Th>Class</Th>
                <Th right>Precision</Th>
                <Th right>Recall</Th>
                <Th right>F1</Th>
                <Th right>Support</Th>
              </tr>
            </thead>
            <tbody>
              {(["negative", "positive"] as const).map((c) => (
                <tr key={c} className="border-b border-line last:border-0">
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    {c}
                  </th>
                  <td className="px-3 py-2 text-right font-mono">{pct(r[c].precision)}</td>
                  <td className="px-3 py-2 text-right font-mono">{pct(r[c].recall)}</td>
                  <td className="px-3 py-2 text-right font-mono">{pct(r[c].f1)}</td>
                  <td className="px-3 py-2 text-right font-mono">{r[c].support}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Stats
        columns={4}
        items={[
          ["Accuracy", pct(r.accuracy)],
          ["Macro F1 (mean of the two F1s)", pct(r.macroF1)],
          ["Always say “negative”", pct(allNeg)],
          ["Positive-class F1", pct(r.positive.f1)],
        ]}
      />
      {rare ? (
        <Verdict tone="warn" title="Accuracy flatters when one class is rare">
          Saying “negative” every time scores {pct(allNeg)} accuracy here and finds no positive review at all. The classifier&rsquo;s positive-class
          precision is {pct(r.positive.precision)}: {r.fp} of its {r.tp + r.fp} positive calls are wrong. Report per-class precision and recall, not
          accuracy alone.
        </Verdict>
      ) : null}

      <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="Accuracy by slice">
        <table className="w-full min-w-[22rem] border-collapse text-sm tabular-nums">
          <caption className="px-3 pt-3 text-left font-semibold">Accuracy by slice (threshold 0.5, every test sentence)</caption>
          <thead>
            <tr className="border-b border-line">
              <Th>Slice</Th>
              <Th right>Sentences</Th>
              <Th right>Accuracy</Th>
            </tr>
          </thead>
          <tbody>
            {slices.map(([label, f]) => {
              const ix = t.testText.map((s, i) => (f(s) ? i : -1)).filter((i) => i >= 0);
              const ok = ix.filter((i) => at05[i] === t.yTest[i]).length;
              return (
                <tr key={label} className="border-b border-line last:border-0">
                  <th scope="row" className="px-3 py-2 text-left font-normal">
                    {label}
                  </th>
                  <td className="px-3 py-2 text-right font-mono">{ix.length.toLocaleString("en")}</td>
                  <td className="px-3 py-2 text-right font-mono">{pct(ok / Math.max(1, ix.length))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {products && probProducts ? (
        <DomainShift products={products} prob={probProducts} testAcc={at05.filter((p, i) => p === t.yTest[i]).length / t.yTest.length} />
      ) : (
        <p className="text-sm text-fg-muted">Loading the product reviews…</p>
      )}
    </div>
  );
}

function DomainShift({ products, prob, testAcc }: { products: ProductReviews; prob: number[]; testAcc: number }) {
  const y = Array.from(products.labels, Number);
  const pred = prob.map((p) => (p >= 0.5 ? 1 : 0));
  const acc = pred.filter((p, i) => p === y[i]).length / y.length;
  const posShare = y.filter(Boolean).length / y.length;
  const predPos = pred.filter(Boolean).length / y.length;
  return (
    <div className="space-y-4">
      <h4 className="font-semibold">The same model on product reviews</h4>
      <Stats
        columns={4}
        items={[
          ["Movie test sentences", pct(testAcc)],
          ["Product-review sentences", pct(acc)],
          ["Always say “positive”", pct(posShare)],
          ["Predicted positive / truly positive", `${pct(predPos, 0)} / ${pct(posShare, 0)}`],
        ]}
      />
      <Verdict tone="bad" title="A new domain undoes most of the gain">
        On {y.length.toLocaleString("en")} sentences about cameras, phones and music players, the movie-trained model is barely better than always
        answering “positive”. It calls only {pct(predPos, 0)} of them positive although {pct(posShare, 0)} are: words like “battery” and “zoom” never
        appeared in its training data, and words that are neutral in film reviews mean something else here. Test on data from where the model will be
        used.
      </Verdict>
    </div>
  );
}

function Generation() {
  const [own, setOwn] = useState("The library will open on Monday, closing at 9 pm.");
  const rows: [string, string][] = [...CANDIDATES, [own, "Your sentence"]];
  return (
    <div className="space-y-4">
      <p className="text-sm">
        Reference: <span className="font-mono">{REFERENCE}</span>
      </p>
      <label htmlFor="gen-own" className="block text-sm font-semibold">
        Your candidate
      </label>
      <input id="gen-own" value={own} onChange={(e) => setOwn(e.target.value)} className="w-full rounded-control border border-line-strong bg-surface p-2 font-mono text-sm" />
      <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="BLEU and ROUGE scores">
        <table className="w-full min-w-[34rem] border-collapse text-sm tabular-nums">
          <caption className="px-3 pt-3 text-left font-semibold">Scores against the reference (0–100)</caption>
          <thead>
            <tr className="border-b border-line">
              <Th>Candidate</Th>
              <Th>What a reader would say</Th>
              <Th right>BLEU</Th>
              <Th right>ROUGE-1</Th>
              <Th right>ROUGE-2</Th>
              <Th right>ROUGE-L</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([c, note], i) => (
              <tr key={i} className="border-b border-line align-top last:border-0">
                <td className="px-3 py-2">{c}</td>
                <td className="px-3 py-2 text-fg-muted">{note}</td>
                <td className="px-3 py-2 text-right font-mono">{sentenceBleu(c, [REFERENCE]).score.toFixed(1)}</td>
                <td className="px-3 py-2 text-right font-mono">{(rougeN(REFERENCE, c, 1).fmeasure * 100).toFixed(1)}</td>
                <td className="px-3 py-2 text-right font-mono">{(rougeN(REFERENCE, c, 2).fmeasure * 100).toFixed(1)}</td>
                <td className="px-3 py-2 text-right font-mono">{(rougeL(REFERENCE, c).fmeasure * 100).toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-fg-muted">
        BLEU as sacrebleu computes a sentence score (13a tokens, n-grams up to 4, brevity penalty, exponential smoothing); ROUGE F-measures as Google&rsquo;s
        rouge-score computes them, without stemming. Both count shared words and word sequences. Neither checks meaning: the sentence that says the
        opposite outscores the faithful paraphrase on every metric.
      </p>
    </div>
  );
}

export function NlpEvalLab() {
  const pol = useLoaded(loadPolarity);
  const prod = useLoaded(loadProducts);
  const [t, setT] = useState<Trained | null>(null);
  const d: PolarityData | null = pol.data;

  useEffect(() => {
    if (!d) return;
    let live = true;
    const timer = setTimeout(() => {
      const { labels, train, test } = polaritySplit(d);
      const m = fitTextClassifier(
        train.map((i) => d.sentences[i]),
        train.map((i) => labels[i]),
        { tokenize: words },
      );
      const testText = test.map((i) => d.sentences[i]);
      if (live) setT({ probTest: m.scores(testText).map(sigmoid), yTest: test.map((i) => labels[i]), testText, scorer: m.scores });
    }, 30);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [d]);

  const probProducts = useMemo(() => (t && prod.data ? t.scorer(prod.data.sentences).map(sigmoid) : null), [t, prod.data]);

  return (
    <div className="@container space-y-10">
      <section className="space-y-4" aria-labelledby="ev-a">
        <h3 id="ev-a" className="text-lg font-semibold">
          1. Look past accuracy
        </h3>
        {!d ? (
          <LoadStatus error={pol.error} retry={pol.retry} what="10,662 movie-review sentences" />
        ) : !t ? (
          <p role="status" className="rounded-panel border border-line bg-surface p-5 text-sm text-fg-muted">
            Training the TF-IDF classifier on 8,530 sentences…
          </p>
        ) : (
          <Classification t={t} products={prod.data} probProducts={probProducts} />
        )}
      </section>
      <section className="space-y-4" aria-labelledby="ev-b">
        <h3 id="ev-b" className="text-lg font-semibold">
          2. Scoring generated text
        </h3>
        <Generation />
      </section>
      <TextCredit items={[CREDITS.polarity, CREDITS.products, "The library sentences in part 2 are invented examples"]} />
    </div>
  );
}
