/*
 * Word vectors for the "Embeddings" lab (and the sequence lab): loading the shipped 8-bit vectors,
 * cosine similarity, nearest neighbours and analogies as gensim's KeyedVectors.most_similar
 * computes them, projection onto a direction, PCA to two dimensions, and averaged sentence
 * vectors. Checked against gensim and NumPy in tests/nlp.test.ts.
 */
export interface VectorsFile {
  dim: number;
  words: string[];
  counts: number[];
  scale: number[];
  data: string;
}

export interface WordVectors {
  dim: number;
  words: string[];
  counts: number[];
  index: Map<string, number>;
  /** The vectors as stored (8-bit values times their scale), row by row. */
  data: Float64Array;
  /** The same rows scaled to unit length. */
  unit: Float64Array;
}

function base64Bytes(s: string) {
  const bin = atob(s);
  const out = new Int8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = (bin.charCodeAt(i) << 24) >> 24;
  return out;
}

export function parseVectors(f: VectorsFile): WordVectors {
  const q = base64Bytes(f.data);
  const n = f.words.length;
  const data = new Float64Array(n * f.dim);
  const unit = new Float64Array(n * f.dim);
  for (let i = 0; i < n; i++) {
    let ss = 0;
    for (let k = 0; k < f.dim; k++) {
      const v = q[i * f.dim + k] * f.scale[i];
      data[i * f.dim + k] = v;
      ss += v * v;
    }
    const norm = Math.sqrt(ss) || 1;
    for (let k = 0; k < f.dim; k++) unit[i * f.dim + k] = data[i * f.dim + k] / norm;
  }
  return { dim: f.dim, words: f.words, counts: f.counts, index: new Map(f.words.map((w, i) => [w, i])), data, unit };
}

export const row = (wv: WordVectors, i: number) => wv.data.subarray(i * wv.dim, (i + 1) * wv.dim);
export const unitRow = (wv: WordVectors, i: number) => wv.unit.subarray(i * wv.dim, (i + 1) * wv.dim);

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>) {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let k = 0; k < a.length; k++) {
    ab += a[k] * b[k];
    aa += a[k] * a[k];
    bb += b[k] * b[k];
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

export function similarity(wv: WordVectors, a: string, b: string) {
  const i = wv.index.get(a);
  const j = wv.index.get(b);
  return i === undefined || j === undefined ? null : cosine(unitRow(wv, i), unitRow(wv, j));
}

/** The k words most similar (by cosine) to a direction, leaving out the given word indices. */
export function nearestTo(wv: WordVectors, v: ArrayLike<number>, k = 10, exclude: ReadonlySet<number> = new Set()) {
  let norm = 0;
  for (let d = 0; d < wv.dim; d++) norm += v[d] * v[d];
  norm = Math.sqrt(norm) || 1;
  const sims: [number, number][] = [];
  for (let i = 0; i < wv.words.length; i++) {
    if (exclude.has(i)) continue;
    let s = 0;
    for (let d = 0; d < wv.dim; d++) s += wv.unit[i * wv.dim + d] * v[d];
    sims.push([s / norm, i]);
  }
  sims.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  return sims.slice(0, k).map(([s, i]) => ({ word: wv.words[i], similarity: s }));
}

export function neighbours(wv: WordVectors, word: string, k = 10) {
  const i = wv.index.get(word);
  return i === undefined ? null : nearestTo(wv, unitRow(wv, i), k, new Set([i]));
}

/**
 * "a is to b as c is to ?": the words nearest b − a + c, built from unit vectors and leaving out
 * the three input words, as gensim's most_similar(positive=[b, c], negative=[a]) does.
 */
export function analogy(wv: WordVectors, a: string, b: string, c: string, k = 5) {
  const ids = [a, b, c].map((w) => wv.index.get(w));
  if (ids.some((i) => i === undefined)) return null;
  const [ia, ib, ic] = ids as number[];
  const v = new Float64Array(wv.dim);
  for (let d = 0; d < wv.dim; d++) v[d] = wv.unit[ib * wv.dim + d] + wv.unit[ic * wv.dim + d] - wv.unit[ia * wv.dim + d];
  return nearestTo(wv, v, k, new Set([ia, ib, ic]));
}

/** Where a word falls along the direction from one word to another, as a cosine. */
export function projectOnto(wv: WordVectors, word: string, from: string, to: string) {
  const [i, f, t] = [word, from, to].map((w) => wv.index.get(w));
  if (i === undefined || f === undefined || t === undefined) return null;
  const dir = new Float64Array(wv.dim);
  for (let d = 0; d < wv.dim; d++) dir[d] = wv.unit[t * wv.dim + d] - wv.unit[f * wv.dim + d];
  return cosine(unitRow(wv, i), dir);
}

/** Mean of the vectors of the known words; unknown words are listed, not guessed. */
export function sentenceVector(wv: WordVectors, tokens: string[]) {
  const v = new Float64Array(wv.dim);
  const unknown: string[] = [];
  let n = 0;
  for (const t of tokens) {
    const i = wv.index.get(t);
    if (i === undefined) {
      unknown.push(t);
      continue;
    }
    for (let d = 0; d < wv.dim; d++) v[d] += wv.data[i * wv.dim + d];
    n++;
  }
  if (n) for (let d = 0; d < wv.dim; d++) v[d] /= n;
  return { vector: v, known: n, unknown };
}

/**
 * Project rows onto their first two principal components (centred; components by power iteration
 * with deflation). Each component's sign is fixed so that its largest-magnitude entry is positive,
 * as scikit-learn's PCA does, so the picture is the same everywhere.
 */
export function pca2(rows: ArrayLike<number>[]) {
  const n = rows.length;
  const dim = rows[0]?.length ?? 0;
  const mean = new Float64Array(dim);
  for (const r of rows) for (let d = 0; d < dim; d++) mean[d] += r[d] / n;
  const X = rows.map((r) => Float64Array.from({ length: dim }, (_, d) => r[d] - mean[d]));
  const cov = new Float64Array(dim * dim);
  for (const x of X) for (let a = 0; a < dim; a++) for (let b = 0; b < dim; b++) cov[a * dim + b] += x[a] * x[b];
  const comps: Float64Array[] = [];
  const variances: number[] = [];
  for (let c = 0; c < 2; c++) {
    let v = Float64Array.from({ length: dim }, (_, d) => 1 + d / dim);
    let lambda = 0;
    for (let it = 0; it < 500; it++) {
      const w = new Float64Array(dim);
      for (let a = 0; a < dim; a++) for (let b = 0; b < dim; b++) w[a] += cov[a * dim + b] * v[b];
      const norm = Math.hypot(...w);
      if (!norm) break;
      const next = w.map((x) => x / norm);
      const change = next.reduce((s, x, d) => s + Math.abs(x - v[d]), 0);
      v = next;
      lambda = norm;
      if (change < 1e-13) break;
    }
    let big = 0;
    for (let d = 0; d < dim; d++) if (Math.abs(v[d]) > Math.abs(v[big])) big = d;
    if (v[big] < 0) v = v.map((x) => -x);
    comps.push(v);
    variances.push(lambda);
    for (let a = 0; a < dim; a++) for (let b = 0; b < dim; b++) cov[a * dim + b] -= lambda * v[a] * v[b];
  }
  return {
    points: X.map((x) => comps.map((v) => x.reduce((s, xi, d) => s + xi * v[d], 0)) as [number, number]),
    components: comps,
    variances,
  };
}
