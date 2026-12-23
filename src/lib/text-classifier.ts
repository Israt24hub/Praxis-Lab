/*
 * The sentence classifier the Path E labs share: tokenise, turn each sentence into a sparse
 * bag-of-words row (counts, presence or TF-IDF), and fit logistic regression on the training split
 * of Sentence Polarity. The L2 penalty (1e-4) was chosen on a validation split cut from the
 * training sentences, never on the test split. Every accuracy a lesson quotes comes out of this
 * code and is checked in tests/nlp.test.ts.
 */
import { countRows, fitFeatures, fitIdf, score, tfidfRows, trainLogistic, type LinearModel, type SparseRow } from "./bow.ts";
import { sentenceVector, type WordVectors } from "./embeddings.ts";
import { words } from "./text.ts";

export interface PolarityData {
  sentences: string[];
  /** "1" positive, "0" negative, one character per sentence. */
  labels: string;
  /** "t" training, "v" test, one character per sentence. */
  split: string;
}

export function polaritySplit(d: PolarityData) {
  const labels = Array.from(d.labels, Number);
  const train: number[] = [];
  const test: number[] = [];
  for (let i = 0; i < d.split.length; i++) (d.split[i] === "t" ? train : test).push(i);
  return { labels, train, test };
}

export type Weighting = "counts" | "binary" | "tfidf";

export interface ClassifierOptions {
  tokenize: (s: string) => string[];
  weighting?: Weighting;
  ngramRange?: [number, number];
  minDf?: number;
  l2?: number;
  steps?: number;
}

export const DEFAULT_L2 = 1e-4;

export function fitTextClassifier(texts: string[], labels: number[], o: ClassifierOptions) {
  const weighting = o.weighting ?? "tfidf";
  const docs = texts.map(o.tokenize);
  const features = fitFeatures(docs, { ngramRange: o.ngramRange ?? [1, 1], minDf: o.minDf ?? 1, binary: weighting === "binary" });
  const counts = countRows(docs, features);
  const idf = fitIdf(counts, features.terms.length);
  const rows = (r: SparseRow[]) => (weighting === "tfidf" ? tfidfRows(r, idf) : r);
  const model: LinearModel = trainLogistic(rows(counts), labels, features.terms.length, { l2: o.l2 ?? DEFAULT_L2, steps: o.steps ?? 200 });
  const vectorize = (t: string[]) => rows(countRows(t.map(o.tokenize), features));
  /** Logits: above 0 means positive. */
  const scores = (t: string[]) => vectorize(t).map((x) => score(model, x));
  return { model, features, idf, vectorize, scores };
}

export const predictions = (scores: number[]) => scores.map((z) => (z >= 0 ? 1 : 0));

export function correct(pred: number[], truth: number[]) {
  let n = 0;
  pred.forEach((p, i) => (n += p === truth[i] ? 1 : 0));
  return n;
}

/** Logistic regression on each sentence's average word vector: trained on the training split, counted on the test split. */
export function averagedVectorClassifier(wv: WordVectors, d: PolarityData) {
  const { labels, train, test } = polaritySplit(d);
  const idx = Int32Array.from({ length: wv.dim }, (_, k) => k);
  const X = (ix: number[]): SparseRow[] => ix.map((i) => ({ idx, val: Float64Array.from(sentenceVector(wv, words(d.sentences[i])).vector) }));
  const model = trainLogistic(X(train), train.map((i) => labels[i]), wv.dim, { l2: DEFAULT_L2 });
  const pred = predictions(X(test).map((x) => score(model, x)));
  return { ok: correct(pred, test.map((i) => labels[i])), n: test.length };
}
