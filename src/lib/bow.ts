/*
 * Bag-of-words and TF-IDF features, and a logistic-regression text classifier, for the "Word and
 * sentence representations" lab (and the evaluation lab). Features follow scikit-learn's
 * CountVectorizer and TfidfVectorizer exactly (alphabetical feature order, smooth idf, l2 rows);
 * training is full-batch Adam from zero weights. Checked against scikit-learn and PyTorch in
 * tests/nlp.test.ts.
 */
export interface SparseRow {
  idx: Int32Array;
  val: Float64Array;
}

/** All n-grams for n in [lo, hi], joined with a space as scikit-learn does. */
export function ngrams(tokens: string[], lo = 1, hi = 1) {
  const out: string[] = [];
  for (let n = lo; n <= hi; n++) for (let i = 0; i + n <= tokens.length; i++) out.push(tokens.slice(i, i + n).join(" "));
  return out;
}

export interface FeatureOptions {
  ngramRange?: [number, number];
  /** Keep terms that occur in at least this many training documents. */
  minDf?: number;
  binary?: boolean;
}

export interface Features {
  terms: string[];
  index: Map<string, number>;
  options: Required<FeatureOptions>;
}

/** Learn the feature list from training documents only. */
export function fitFeatures(docs: string[][], o: FeatureOptions = {}): Features {
  const options = { ngramRange: o.ngramRange ?? ([1, 1] as [number, number]), minDf: o.minDf ?? 1, binary: o.binary ?? false };
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(ngrams(d, ...options.ngramRange))) df.set(t, (df.get(t) ?? 0) + 1);
  const terms = [...df.entries()]
    .filter(([, n]) => n >= options.minDf)
    .map(([t]) => t)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { terms, index: new Map(terms.map((t, i) => [t, i])), options };
}

/** Term counts per document (binary: 1 for present); unknown terms are ignored. */
export function countRows(docs: string[][], f: Features): SparseRow[] {
  return docs.map((d) => {
    const c = new Map<number, number>();
    for (const t of ngrams(d, ...f.options.ngramRange)) {
      const j = f.index.get(t);
      if (j !== undefined) c.set(j, f.options.binary ? 1 : (c.get(j) ?? 0) + 1);
    }
    const idx = Int32Array.from([...c.keys()].sort((a, b) => a - b));
    return { idx, val: Float64Array.from(idx, (j) => c.get(j)!) };
  });
}

/** scikit-learn's smooth idf: ln((1 + n) / (1 + df)) + 1. */
export function fitIdf(rows: SparseRow[], nFeatures: number) {
  const df = new Float64Array(nFeatures);
  for (const r of rows) for (const j of r.idx) df[j]++;
  const n = rows.length;
  return df.map((d) => Math.log((1 + n) / (1 + d)) + 1);
}

/** Multiply counts by idf and scale each row to unit length. */
export function tfidfRows(rows: SparseRow[], idf: Float64Array): SparseRow[] {
  return rows.map((r) => {
    const val = r.val.map((v, k) => v * idf[r.idx[k]]);
    const norm = Math.hypot(...val);
    return { idx: r.idx, val: norm > 0 ? val.map((v) => v / norm) : val };
  });
}

/* ---------- Logistic regression ---------- */

export interface LinearModel {
  w: Float64Array;
  b: number;
}

const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
export const score = (m: LinearModel, x: SparseRow) => {
  let z = m.b;
  for (let k = 0; k < x.idx.length; k++) z += m.w[x.idx[k]] * x.val[k];
  return z;
};
export const probability = (m: LinearModel, x: SparseRow) => sigmoid(score(m, x));

export interface TrainOptions {
  steps?: number;
  lr?: number;
  /** L2 penalty: adds (l2 / 2)·‖w‖² to the mean log loss (the bias is not penalised). */
  l2?: number;
}

/** Full-batch Adam on the mean binary cross-entropy, from zero weights. */
export function trainLogistic(X: SparseRow[], y: number[], nFeatures: number, o: TrainOptions = {}): LinearModel {
  const steps = o.steps ?? 200;
  const lr = o.lr ?? 0.1;
  const l2 = o.l2 ?? 0;
  const w = new Float64Array(nFeatures);
  let b = 0;
  const mw = new Float64Array(nFeatures);
  const vw = new Float64Array(nFeatures);
  let mb = 0;
  let vb = 0;
  const g = new Float64Array(nFeatures);
  const [b1, b2, eps] = [0.9, 0.999, 1e-8];
  const n = X.length;
  for (let t = 1; t <= steps; t++) {
    g.fill(0);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      const x = X[i];
      let z = b;
      for (let k = 0; k < x.idx.length; k++) z += w[x.idx[k]] * x.val[k];
      const d = (sigmoid(z) - y[i]) / n;
      gb += d;
      for (let k = 0; k < x.idx.length; k++) g[x.idx[k]] += d * x.val[k];
    }
    const c1 = 1 - b1 ** t;
    const c2 = 1 - b2 ** t;
    for (let j = 0; j < nFeatures; j++) {
      const gj = g[j] + l2 * w[j];
      mw[j] = b1 * mw[j] + (1 - b1) * gj;
      vw[j] = b2 * vw[j] + (1 - b2) * gj * gj;
      w[j] -= (lr * (mw[j] / c1)) / (Math.sqrt(vw[j] / c2) + eps);
    }
    mb = b1 * mb + (1 - b1) * gb;
    vb = b2 * vb + (1 - b2) * gb * gb;
    b -= (lr * (mb / c1)) / (Math.sqrt(vb / c2) + eps);
  }
  return { w, b };
}

export function accuracy(m: LinearModel, X: SparseRow[], y: number[], threshold = 0.5) {
  let ok = 0;
  for (let i = 0; i < X.length; i++) if ((probability(m, X[i]) >= threshold ? 1 : 0) === y[i]) ok++;
  return ok / X.length;
}

/** The terms with the largest positive and negative weights. */
export function topTerms(m: LinearModel, terms: string[], k = 10) {
  const order = Array.from(m.w.keys()).sort((a, b) => m.w[b] - m.w[a] || a - b);
  return {
    positive: order.slice(0, k).map((j) => [terms[j], m.w[j]] as const),
    negative: order
      .slice(-k)
      .reverse()
      .map((j) => [terms[j], m.w[j]] as const),
  };
}
