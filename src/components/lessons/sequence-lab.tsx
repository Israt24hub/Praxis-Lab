"use client";

import { useMemo, useState } from "react";

import { buttonStyles } from "@/components/ui/button";
import { nearestTo, row, type WordVectors } from "@/lib/embeddings";
import { attend, GRADIENT_STEPS, gradientReach, readerProbabilities, type RnnWeights } from "@/lib/sequence";
import { CREDITS, loadReaders, loadVectors, type ReaderWeights, type SequenceModels } from "@/lib/text-data";
import { words } from "@/lib/text";

import { ChartFrame, Checkbox, LegendItem, pct, Segmented, Stats, StepSlider, ticks, Verdict } from "./lab-ui";
import { LoadStatus, TextCredit, useLoaded } from "./use-text-data";

/*
 * "Sequence models and attention": two small readers (a tanh RNN and an LSTM trained beforehand in
 * PyTorch) update their opinion word by word; random networks show how far back a gradient reaches;
 * and attention is worked out by hand with word vectors.
 */

const PRESETS = [
  "an utterly charming and hilarious film",
  "not bad at all",
  "the acting is good but the plot is a mess",
  "i expected to hate it , but it won me over",
];

const toWeights = (r: ReaderWeights): RnnWeights => ({
  input: r.input,
  hidden: r.hidden,
  wih: Float64Array.from(r.wih),
  whh: Float64Array.from(r.whh),
  bih: Float64Array.from(r.bih),
  bhh: Float64Array.from(r.bhh),
});
function Bar({ v }: { v: number }) {
  return (
    <span className="relative block h-3 rounded-full bg-sunken" aria-hidden>
      <span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
      <span
        className={v >= 0.5 ? "absolute inset-y-0 left-1/2 rounded-r-full bg-primary" : "absolute inset-y-0 rounded-l-full bg-danger"}
        style={v >= 0.5 ? { width: `${(v - 0.5) * 100}%` } : { left: `${v * 100}%`, width: `${(0.5 - v) * 100}%` }}
      />
    </span>
  );
}

function Reader({ wv, m }: { wv: WordVectors; m: SequenceModels }) {
  const [text, setText] = useState(PRESETS[1]);
  const weights = useMemo(() => ({ rnn: toWeights(m.rnn), lstm: toWeights(m.lstm) }), [m]);
  const toks = words(text.toLowerCase());
  const known = toks.filter((t) => wv.index.has(t));
  const xs = known.map((t) => row(wv, wv.index.get(t)!));
  const p = { rnn: readerProbabilities(weights.rnn, m.rnn.headW, m.rnn.headB, "rnn", xs), lstm: readerProbabilities(weights.lstm, m.lstm.headW, m.lstm.headB, "lstm", xs) };
  const skipped = toks.filter((t) => !wv.index.has(t));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((t) => (
          <button key={t} type="button" aria-pressed={text === t} onClick={() => setText(t)} className={buttonStyles(text === t ? "primary" : "secondary", "px-3 py-1.5 text-sm")}>
            {t}
          </button>
        ))}
      </div>
      <label htmlFor="seq-text" className="block text-sm font-semibold">
        Sentence
      </label>
      <input id="seq-text" value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-control border border-line-strong bg-surface p-2 font-mono text-sm" />
      {known.length ? (
        <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="Reader probabilities word by word">
          <table className="w-full min-w-[24rem] border-collapse text-sm tabular-nums">
            <caption className="px-3 pt-3 text-left font-semibold">Chance the review is positive, after reading each word</caption>
            <thead>
              <tr className="border-b border-line text-left">
                <th scope="col" className="px-3 py-2 font-semibold">
                  After
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  RNN
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  LSTM
                </th>
              </tr>
            </thead>
            <tbody>
              {known.map((t, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  <th scope="row" className="px-3 py-1.5 text-left font-mono font-normal">
                    {t}
                  </th>
                  {(["rnn", "lstm"] as const).map((k) => (
                    <td key={k} className="px-3 py-1.5">
                      <span className="grid grid-cols-[3.5rem_minmax(4rem,1fr)] items-center gap-2">
                        <span className="font-mono">{pct(p[k][i], 0)}</span>
                        <Bar v={p[k][i]} />
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-fg-muted">None of these words has a vector, so there is nothing to read.</p>
      )}
      {skipped.length ? <p className="text-sm text-fg-muted">Skipped (no vector): {skipped.join(", ")}.</p> : null}
      <Stats
        columns={4}
        items={[
          ["RNN, test accuracy", pct(m.rnn.testAccuracy)],
          ["LSTM, test accuracy", pct(m.lstm.testAccuracy)],
          ["Averaged word vectors", "66.3%"],
          ["TF-IDF bag of words", "76.0%"],
        ]}
      />
      <p className="text-sm text-fg-muted">
        Both readers see the same frozen 50-number word vectors and have 32 hidden units. The LSTM beats averaging the same vectors, but neither beats a
        bag of words whose weights are learned for every word: small sequence models need far more data than 8,530 sentences.
      </p>
    </div>
  );
}

const SCALES = [0.5, 1, 1.5, 2, 3];
const MULTIPLIERS = [1, 2, 4, 8, 16];
const FORGET = [0, 1, 2, 3];
const T = GRADIENT_STEPS;

function Gradients() {
  const [kind, setKind] = useState<"rnn" | "lstm">("rnn");
  const [sIdx, setSIdx] = useState(1);
  const [fIdx, setFIdx] = useState(0);
  const g = gradientReach(kind, SCALES[sIdx], FORGET[fIdx]);
  const rel = g.map((v) => Math.log10(Math.max(v / g[T - 1], 1e-30)));
  const lo = Math.min(-2, Math.floor(Math.min(...rel)));
  const W = 640;
  const Hh = 260;
  const x = (t: number) => 50 + (t / (T - 1)) * (W - 70);
  const y = (v: number) => 20 + ((0 - v) / (0 - lo)) * (Hh - 60);
  const step = lo < -16 ? 4 : lo < -8 ? 2 : 1;
  const ratio = g[0] / g[T - 1];
  return (
    <div className="space-y-4">
      <div className="grid gap-4 rounded-panel border border-line bg-surface p-4 sm:p-5 @2xl:grid-cols-3">
        <Segmented legend="Network" value={kind} onChange={setKind} options={[["rnn", "Tanh RNN"], ["lstm", "LSTM"]]} />
        <StepSlider label="Weight scale" values={SCALES} index={sIdx} onChange={setSIdx} format={(v) => `${v}×`} help="1× is PyTorch's default: uniform in ±1/√32." />
        {kind === "lstm" ? (
          <StepSlider label="Forget-gate bias" values={FORGET} index={fIdx} onChange={setFIdx} help="Higher keeps the forget gate open, so the cell state carries information forward." />
        ) : (
          <p className="text-sm text-fg-muted">A tanh RNN has no gates: its state is rewritten at every step.</p>
        )}
      </div>
      <ChartFrame label="Gradient size for each input position" legend={<LegendItem swatch={<line x1="1" y1="7" x2="19" y2="7" className="stroke-primary" strokeWidth="3" />}>gradient for word t, relative to the last word (log scale)</LegendItem>}>
        <svg viewBox={`0 0 ${W} ${Hh}`} className="min-w-[32rem]" role="img" aria-label={`Gradient from the first word is ${ratio.toExponential(1)} times the gradient from the last word`}>
          {ticks(lo, 0, step).map((v) => (
            <g key={v}>
              <line x1={50} x2={W - 20} y1={y(v)} y2={y(v)} className="stroke-line" />
              <text x={44} y={y(v) + 4} textAnchor="end" className="fill-fg-muted text-[11px]">
                {v === 0 ? "1" : `10^${v}`}
              </text>
            </g>
          ))}
          {[1, 10, 20, 30, 40].map((t) => (
            <text key={t} x={x(t - 1)} y={Hh - 18} textAnchor="middle" className="fill-fg-muted text-[11px]">
              {t}
            </text>
          ))}
          <text x={(W + 30) / 2} y={Hh - 2} textAnchor="middle" className="fill-fg-muted text-[12px]">
            word position t (40 words)
          </text>
          <polyline points={rel.map((v, t) => `${x(t)},${y(v)}`).join(" ")} fill="none" className="stroke-primary" strokeWidth={2.5} />
        </svg>
      </ChartFrame>
      <Verdict tone={ratio < 1e-6 ? "bad" : ratio < 1e-2 ? "warn" : "good"} title={`The first word's gradient is ${ratio.toExponential(1)} times the last word's`}>
        {ratio < 1e-6
          ? "Training signal from early words has all but vanished: the network cannot learn what they mean for the label."
          : ratio < 1e-2
            ? "Early words still get some signal, but much less than recent ones."
            : "Early words get a training signal comparable to recent ones."}{" "}
        Random weights, 16-number inputs, 32 hidden units; the same seed every time.
      </Verdict>
    </div>
  );
}

function Attention({ wv }: { wv: WordVectors }) {
  const [text, setText] = useState("the acting is good but the plot is a mess");
  const [q, setQ] = useState(3);
  const [scaled, setScaled] = useState(true);
  const [self, setSelf] = useState(false);
  const [multIdx, setMultIdx] = useState(0);
  const toks = words(text.toLowerCase()).filter((t) => wv.index.has(t));
  const qi = Math.min(q, toks.length - 1);
  if (toks.length < 2) {
    return (
      <div className="space-y-3">
        <label htmlFor="att-text" className="block text-sm font-semibold">
          Sentence
        </label>
        <input id="att-text" value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-control border border-line-strong bg-surface p-2 font-mono text-sm" />
        <p className="text-sm text-fg-muted">Type at least two words that have vectors.</p>
      </div>
    );
  }
  const ids = toks.map((t) => wv.index.get(t)!);
  const vecs = ids.map((i) => row(wv, i));
  const keep = toks.map((_, i) => self || i !== qi);
  const keys = vecs.filter((_, i) => keep[i]);
  const mult = MULTIPLIERS[multIdx];
  const a = attend(Float64Array.from(vecs[qi], (v) => v * mult), keys, keys, scaled);
  const weights = toks.map((_, i) => (keep[i] ? a.weights[keep.slice(0, i).filter(Boolean).length] : null));
  const near = nearestTo(wv, a.output, 3, new Set());
  return (
    <div className="space-y-4">
      <label htmlFor="att-text" className="block text-sm font-semibold">
        Sentence
      </label>
      <input id="att-text" value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-control border border-line-strong bg-surface p-2 font-mono text-sm" />
      <div className="grid gap-4 @2xl:grid-cols-2">
        <div>
          <label htmlFor="att-q" className="block text-sm font-semibold">
            Query word
          </label>
          <select id="att-q" value={qi} onChange={(e) => setQ(Number(e.target.value))} className="mt-1 w-full rounded-control border border-line-strong bg-surface p-2 font-mono text-sm">
            {toks.map((t, i) => (
              <option key={i} value={i}>
                {i + 1}. {t}
              </option>
            ))}
          </select>
        </div>
        <StepSlider
          label="Score multiplier"
          values={MULTIPLIERS}
          index={multIdx}
          onChange={setMultIdx}
          format={(v) => `${v}×`}
          help="A transformer learns query and key projections that set how sharp attention is; multiplying the query imitates that."
        />
        <Checkbox
          checked={scaled}
          onChange={setScaled}
          label="Divide scores by √50"
          help="Transformers divide by √d so scores do not grow with the vector size. These word vectors are short (median length about 2.6), so the division makes the weights nearly even."
        />
        <Checkbox checked={self} onChange={setSelf} label="Let the word attend to itself" help="A word's vector is most similar to itself, so it then gets the largest share." />
      </div>
      <ol className="space-y-1.5" aria-label={`Attention weights for the query ${toks[qi]}`}>
        {toks.map((t, i) => (
          <li key={i} className="grid grid-cols-[7rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm">
            <span className={i === qi ? "font-mono font-semibold" : "font-mono"}>
              {t}
              {i === qi ? " (query)" : ""}
            </span>
            <span className="h-2.5 rounded-full bg-sunken" aria-hidden>
              <span className="block h-2.5 rounded-full bg-primary" style={{ width: `${(weights[i] ?? 0) * 100}%` }} />
            </span>
            <span className="text-right font-mono tabular-nums">{weights[i] === null ? "—" : pct(weights[i]!, 0)}</span>
          </li>
        ))}
      </ol>
      <p className="text-sm text-fg-muted">
        The output is the weighted average of the word vectors; its nearest words are {near.map((n) => `“${n.word}”`).join(", ")}. Here queries, keys and
        values are the raw word vectors, so attention simply follows similarity, and with nearly even weights the output is close to the sentence average.
        A transformer learns separate query, key and value projections, so that a word can learn to look for whatever it needs, such as the noun an
        adjective describes.
      </p>
    </div>
  );
}

export function SequenceLab() {
  const vec = useLoaded(loadVectors);
  const readers = useLoaded(loadReaders);
  return (
    <div className="@container space-y-10">
      <section className="space-y-4" aria-labelledby="seq-a">
        <h3 id="seq-a" className="text-lg font-semibold">
          1. Two readers, word by word
        </h3>
        {vec.data && readers.data ? (
          <Reader wv={vec.data} m={readers.data} />
        ) : (
          <LoadStatus error={vec.error ?? readers.error} retry={vec.error ? vec.retry : readers.retry} what="the word vectors and the two trained readers" />
        )}
      </section>
      <section className="space-y-4" aria-labelledby="seq-b">
        <h3 id="seq-b" className="text-lg font-semibold">
          2. How far back does the training signal reach?
        </h3>
        <Gradients />
      </section>
      <section className="space-y-4" aria-labelledby="seq-c">
        <h3 id="seq-c" className="text-lg font-semibold">
          3. Attention by hand
        </h3>
        {vec.data ? <Attention wv={vec.data} /> : <LoadStatus error={vec.error} retry={vec.retry} what="the word vectors" />}
      </section>
      <TextCredit items={[CREDITS.readers, CREDITS.vectors, CREDITS.polarity]} />
    </div>
  );
}
