"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { buttonStyles } from "@/components/ui/button";
import { analogy, cosine, neighbours, pca2, projectOnto, row, sentenceVector, type WordVectors } from "@/lib/embeddings";
import { averagedVectorClassifier, type PolarityData } from "@/lib/text-classifier";
import { CREDITS, loadPolarity, loadVectors } from "@/lib/text-data";
import { words } from "@/lib/text";

import { ChartFrame, pct, Stats, Verdict } from "./lab-ui";
import { LoadStatus, TextCredit, useLoaded } from "./use-text-data";

/*
 * "Embeddings": 50-dimensional word2vec vectors trained beforehand on public-domain books and
 * speeches. Look up neighbours, try analogies, measure a direction, map words to 2-D, and average
 * words into a sentence vector.
 */

const NEIGHBOUR_PRESETS = ["good", "film", "boring", "monday", "king", "doctor"];
const ANALOGIES: [string, string, string, string][] = [
  ["man", "king", "woman", "queen"],
  ["good", "better", "bad", "worse"],
  ["two", "three", "four", "five"],
  ["france", "paris", "england", "london"],
  ["he", "his", "she", "her"],
];
const DIRECTION_WORDS = "actor actress professor soldier doctor lawyer judge priest king queen cook servant teacher governess housekeeper nurse maid father mother husband wife".split(" ");
const MAP_SETS: [string, string][] = [
  ["People", "king queen prince lady man woman boy girl father mother son daughter"],
  ["Films and feelings", "film movie story music comedy thriller good great bad awful boring funny"],
  ["Numbers and days", "two three four five six ten monday tuesday friday sunday week month"],
];

function Neighbours({ wv }: { wv: WordVectors }) {
  const [word, setWord] = useState("good");
  const q = word.trim().toLowerCase();
  const list = neighbours(wv, q, 10);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="emb-word" className="block text-sm font-semibold">
            Word
          </label>
          <input id="emb-word" value={word} onChange={(e) => setWord(e.target.value)} className="w-44 rounded-control border border-line-strong bg-surface p-2 font-mono text-sm" />
        </div>
        {NEIGHBOUR_PRESETS.map((w) => (
          <button key={w} type="button" aria-pressed={q === w} onClick={() => setWord(w)} className={buttonStyles(q === w ? "primary" : "secondary", "px-3 py-1.5 text-sm")}>
            {w}
          </button>
        ))}
      </div>
      {list ? (
        <ol className="space-y-1.5" aria-label={`Nearest words to ${q}`}>
          {list.map((n) => (
            <li key={n.word} className="grid grid-cols-[8rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm">
              <span className="truncate font-mono">{n.word}</span>
              <span className="h-2.5 rounded-full bg-sunken" aria-hidden>
                <span className="block h-2.5 rounded-full bg-primary" style={{ width: `${Math.max(0, n.similarity) * 100}%` }} />
              </span>
              <span className="text-right font-mono tabular-nums">{n.similarity.toFixed(2)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-fg-muted">“{q}” is not among the 10,000 words that have a vector.</p>
      )}
    </div>
  );
}

function Analogy({ wv }: { wv: WordVectors }) {
  const [abc, setAbc] = useState<[string, string, string]>(["man", "king", "woman"]);
  const preset = ANALOGIES.find(([a, b, c]) => a === abc[0] && b === abc[1] && c === abc[2]);
  const res = analogy(wv, ...(abc.map((w) => w.trim().toLowerCase()) as [string, string, string]), 5);
  const hit = preset && res ? res.findIndex((r) => r.word === preset[3]) : -1;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {ANALOGIES.map(([a, b, c]) => (
          <button
            key={a + b}
            type="button"
            aria-pressed={preset?.[0] === a && preset?.[1] === b}
            onClick={() => setAbc([a, b, c])}
            className={buttonStyles(preset?.[0] === a && preset?.[1] === b ? "primary" : "secondary", "px-3 py-1.5 text-sm")}
          >
            {a} : {b} :: {c} : ?
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2 text-sm">
        {(["a", "is to b", "as c"] as const).map((lab, k) => (
          <div key={lab}>
            <label htmlFor={`emb-an-${k}`} className="block font-semibold">
              {lab}
            </label>
            <input
              id={`emb-an-${k}`}
              value={abc[k]}
              onChange={(e) => setAbc((old) => old.map((v, j) => (j === k ? e.target.value : v)) as [string, string, string])}
              className="w-32 rounded-control border border-line-strong bg-surface p-2 font-mono"
            />
          </div>
        ))}
        <span className="pb-2">is to ?</span>
      </div>
      {res ? (
        <>
          <p className="text-sm">
            Nearest to <span className="font-mono">{abc[1]} − {abc[0]} + {abc[2]}</span> (the three input words left out):{" "}
            {res.map((r, i) => (
              <span key={r.word}>
                {i ? ", " : ""}
                <span className="font-mono font-semibold">{r.word}</span> <span className="text-fg-muted">({r.similarity.toFixed(2)})</span>
              </span>
            ))}
          </p>
          {preset ? (
            <Verdict tone={hit === 0 ? "good" : hit > 0 ? "warn" : "bad"} title={hit === 0 ? `“${preset[3]}” comes first` : hit > 0 ? `“${preset[3]}” is number ${hit + 1}` : `“${preset[3]}” is not in the top five`}>
              {hit === 0
                ? "This one works with these small vectors."
                : "Analogies are a famous party trick of large embeddings trained on billions of words. These 50-dimensional vectors learned from about 2.8 million words of old books and speeches, and the trick often fails."}
            </Verdict>
          ) : null}
        </>
      ) : (
        <p className="text-sm text-fg-muted">One of the words has no vector.</p>
      )}
    </div>
  );
}

function Direction({ wv }: { wv: WordVectors }) {
  const pts = DIRECTION_WORDS.filter((w) => wv.index.has(w))
    .map((w) => ({ w, v: projectOnto(wv, w, "he", "she")! }))
    .sort((a, b) => a.v - b.v);
  const W = 640;
  const x = (v: number) => 40 + ((v + 0.5) / 1) * (W - 80);
  return (
    <div className="space-y-3">
      <ChartFrame label="Words placed along the direction from he to she">
        <svg viewBox={`0 0 ${W} ${pts.length * 18 + 40}`} className="min-w-[34rem]" role="img" aria-label={`Projection onto he to she: ${pts.map((p) => `${p.w} ${p.v.toFixed(2)}`).join(", ")}`}>
          <line x1={x(0)} x2={x(0)} y1={10} y2={pts.length * 18 + 20} className="stroke-line-strong" />
          <text x={x(-0.5)} y={pts.length * 18 + 36} className="fill-fg-muted text-[12px]">
            ← closer to “he”
          </text>
          <text x={x(0.5)} y={pts.length * 18 + 36} textAnchor="end" className="fill-fg-muted text-[12px]">
            closer to “she” →
          </text>
          {pts.map((p, i) => (
            <g key={p.w}>
              <circle cx={x(p.v)} cy={20 + i * 18} r={4} className="fill-primary" />
              <text x={x(p.v) + (p.v < 0 ? -8 : 8)} y={24 + i * 18} textAnchor={p.v < 0 ? "end" : "start"} className="fill-fg text-[12px]">
                {p.w} {p.v.toFixed(2)}
              </text>
            </g>
          ))}
        </svg>
      </ChartFrame>
      <p className="text-sm text-fg-muted">
        Each value is the cosine between a word and the direction vec(she) − vec(he). It measures which pronoun a word appears near in the training texts
        (mostly 19th-century novels, the Bible and presidential speeches): “husband” lands on the “she” side because the books talk about <em>her</em> husband.
        Embeddings copy the associations in their text, including stereotypes about jobs.
      </p>
    </div>
  );
}

function WordMap({ wv }: { wv: WordVectors }) {
  const [text, setText] = useState(MAP_SETS[0][1]);
  const ws = [...new Set(words(text.toLowerCase()))].filter((w) => wv.index.has(w)).slice(0, 30);
  const missing = words(text.toLowerCase()).filter((w) => !wv.index.has(w));
  const p = ws.length >= 3 ? pca2(ws.map((w) => row(wv, wv.index.get(w)!))) : null;
  const W = 600;
  const H = 360;
  let sx = (v: number) => v;
  let sy = (v: number) => v;
  if (p) {
    const xs = p.points.map((q) => q[0]);
    const ys = p.points.map((q) => q[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    sx = (v) => 50 + ((v - x0) / (x1 - x0 || 1)) * (W - 140);
    sy = (v) => H - 30 - ((v - y0) / (y1 - y0 || 1)) * (H - 60);
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {MAP_SETS.map(([label, t]) => (
          <button key={label} type="button" aria-pressed={text === t} onClick={() => setText(t)} className={buttonStyles(text === t ? "primary" : "secondary", "px-3 py-1.5 text-sm")}>
            {label}
          </button>
        ))}
      </div>
      <label htmlFor="emb-map" className="block text-sm font-semibold">
        Words to map (up to 30)
      </label>
      <input id="emb-map" value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-control border border-line-strong bg-surface p-2 font-mono text-sm" />
      {p ? (
        <ChartFrame label="Words projected onto their first two principal components">
          <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[32rem]" role="img" aria-label={`Map of ${ws.length} words`}>
            <rect x={0} y={0} width={W} height={H} className="fill-surface" />
            {ws.map((w, i) => (
              <g key={w}>
                <circle cx={sx(p.points[i][0])} cy={sy(p.points[i][1])} r={4} className="fill-primary" />
                <text x={sx(p.points[i][0]) + 7} y={sy(p.points[i][1]) + 4} className="fill-fg text-[13px]">
                  {w}
                </text>
              </g>
            ))}
          </svg>
        </ChartFrame>
      ) : (
        <p className="text-sm text-fg-muted">Enter at least three words that have vectors.</p>
      )}
      <p className="text-sm text-fg-muted">
        PCA squeezes 50 dimensions into 2, so the picture keeps only the two directions along which these words differ most.
        {missing.length ? ` No vector for: ${missing.join(", ")}.` : ""}
      </p>
    </div>
  );
}

function SentenceVectors({ wv, d }: { wv: WordVectors; d: PolarityData | null }) {
  const [a, setA] = useState("the film was good");
  const [b, setB] = useState("the film was not good");
  const [acc, setAcc] = useState<{ ok: number; n: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const va = sentenceVector(wv, words(a.toLowerCase()));
  const vb = sentenceVector(wv, words(b.toLowerCase()));
  const sim = va.known && vb.known ? cosine(va.vector, vb.vector) : null;
  const train = () => {
    if (!d) return;
    setBusy(true);
    setTimeout(() => {
      if (!live.current) return;
      const r = averagedVectorClassifier(wv, d);
      if (!live.current) return;
      setAcc(r);
      setBusy(false);
    }, 30);
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 @2xl:grid-cols-2">
        {[
          ["Sentence A", a, setA],
          ["Sentence B", b, setB],
        ].map(([label, v, set]) => (
          <div key={label as string}>
            <label htmlFor={`emb-${label}`} className="block text-sm font-semibold">
              {label as string}
            </label>
            <input
              id={`emb-${label}`}
              value={v as string}
              onChange={(e) => (set as (s: string) => void)(e.target.value)}
              className="w-full rounded-control border border-line-strong bg-surface p-2 font-mono text-sm"
            />
          </div>
        ))}
      </div>
      <p className="text-sm">
        Cosine similarity of the averaged vectors: <span className="font-mono font-semibold">{sim === null ? "—" : sim.toFixed(3)}</span>
        {va.unknown.length + vb.unknown.length ? <span className="text-fg-muted"> (skipped, no vector: {[...va.unknown, ...vb.unknown].join(", ")})</span> : null}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={train} disabled={!d || busy || !!acc} className={buttonStyles("primary", "px-4 py-2")}>
          {busy ? "Training…" : acc ? "Trained" : "Train a classifier on averaged vectors"}
        </button>
        <p className="text-sm text-fg-muted" aria-live="polite">
          {d ? "Logistic regression on each sentence's average word vector (50 numbers per sentence)." : "Loading the sentences…"}
        </p>
      </div>
      {acc ? (
        <Stats
          columns={2}
          items={[
            ["Averaged word vectors", `${pct(acc.ok / acc.n)}`],
            ["TF-IDF bag of words (previous lesson)", "76.0%"],
          ]}
        />
      ) : null}
    </div>
  );
}

export function EmbeddingLab() {
  const vec = useLoaded(loadVectors);
  const pol = useLoaded(loadPolarity);
  const wv = vec.data;
  const sections = useMemo(
    () =>
      wv
        ? ([
            ["Nearest neighbours", <Neighbours key="n" wv={wv} />],
            ["Analogies", <Analogy key="a" wv={wv} />],
            ["A direction in the space", <Direction key="d" wv={wv} />],
            ["A map of the space", <WordMap key="m" wv={wv} />],
          ] as const)
        : null,
    [wv],
  );
  if (!wv || !sections) return <LoadStatus error={vec.error} retry={vec.retry} what="10,000 word vectors" />;
  return (
    <div className="@container space-y-10">
      {sections.map(([title, el], i) => (
        <section key={title} className="space-y-4" aria-labelledby={`emb-s${i}`}>
          <h3 id={`emb-s${i}`} className="text-lg font-semibold">
            {i + 1}. {title}
          </h3>
          {el}
        </section>
      ))}
      <section className="space-y-4" aria-labelledby="emb-s4">
        <h3 id="emb-s4" className="text-lg font-semibold">
          5. From words to a sentence
        </h3>
        <SentenceVectors wv={wv} d={pol.data} />
      </section>
      <TextCredit items={[CREDITS.vectors, CREDITS.polarity]} />
    </div>
  );
}
