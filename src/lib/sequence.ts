/*
 * Sequence models for the "Sequence models and attention" lab: a vanilla (tanh) RNN and an LSTM
 * with PyTorch's weight layout and gate order (input, forget, cell, output), the gradient of the
 * final state with respect to each input (how far back a signal reaches), and scaled dot-product
 * attention. Checked against PyTorch in tests/nlp.test.ts.
 */
import { mulberry32 } from "./rng.ts";

export interface RnnWeights {
  input: number;
  hidden: number;
  /** hidden × input, hidden × hidden, and the two biases, as torch.nn.RNN stores them. */
  wih: Float64Array;
  whh: Float64Array;
  bih: Float64Array;
  bhh: Float64Array;
}

/** The same fields with 4·hidden rows, gates in PyTorch's order: input, forget, cell (g), output. */
export type LstmWeights = RnnWeights;

const sig = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

function affine(W: Float64Array, rows: number, cols: number, x: ArrayLike<number>, out: Float64Array, offset = 0) {
  for (let r = 0; r < rows; r++) {
    let s = 0;
    for (let c = 0; c < cols; c++) s += W[r * cols + c] * x[c];
    out[offset + r] += s;
  }
}

/** h_t = tanh(W_ih x_t + b_ih + W_hh h_(t−1) + b_hh), from h_0 = 0. */
export function rnnForward(w: RnnWeights, xs: ArrayLike<number>[]) {
  const H = w.hidden;
  let h = new Float64Array(H);
  const hs: Float64Array[] = [];
  for (const x of xs) {
    const z = Float64Array.from(w.bih, (b, i) => b + w.bhh[i]);
    affine(w.wih, H, w.input, x, z);
    affine(w.whh, H, H, h, z);
    h = z.map(Math.tanh);
    hs.push(h);
  }
  return hs;
}

export interface LstmStep {
  h: Float64Array;
  c: Float64Array;
  i: Float64Array;
  f: Float64Array;
  g: Float64Array;
  o: Float64Array;
}

export function lstmForward(w: LstmWeights, xs: ArrayLike<number>[]) {
  const H = w.hidden;
  let h = new Float64Array(H);
  let c = new Float64Array(H);
  const steps: LstmStep[] = [];
  for (const x of xs) {
    const z = Float64Array.from(w.bih, (b, k) => b + w.bhh[k]);
    affine(w.wih, 4 * H, w.input, x, z);
    affine(w.whh, 4 * H, H, h, z);
    const i = z.subarray(0, H).map(sig);
    const f = z.subarray(H, 2 * H).map(sig);
    const g = z.subarray(2 * H, 3 * H).map(Math.tanh);
    const o = z.subarray(3 * H, 4 * H).map(sig);
    c = c.map((cp, k) => f[k] * cp + i[k] * g[k]);
    h = c.map((ck, k) => o[k] * Math.tanh(ck));
    steps.push({ h, c, i, f, g, o });
  }
  return steps;
}

/** d(sum of h_T)/d x_t for every t, by backpropagation through time. Returns one vector per step. */
export function rnnInputGradients(w: RnnWeights, xs: ArrayLike<number>[]) {
  const H = w.hidden;
  const D = w.input;
  const hs = rnnForward(w, xs);
  const grads: Float64Array[] = new Array(xs.length);
  let dh = new Float64Array(H).fill(1);
  for (let t = xs.length - 1; t >= 0; t--) {
    const dz = dh.map((g, k) => g * (1 - hs[t][k] ** 2));
    const dx = new Float64Array(D);
    for (let r = 0; r < H; r++) for (let c = 0; c < D; c++) dx[c] += w.wih[r * D + c] * dz[r];
    grads[t] = dx;
    const prev = new Float64Array(H);
    for (let r = 0; r < H; r++) for (let c = 0; c < H; c++) prev[c] += w.whh[r * H + c] * dz[r];
    dh = prev;
  }
  return grads;
}

export function lstmInputGradients(w: LstmWeights, xs: ArrayLike<number>[]) {
  const H = w.hidden;
  const D = w.input;
  const s = lstmForward(w, xs);
  const grads: Float64Array[] = new Array(xs.length);
  let dh = new Float64Array(H).fill(1);
  let dc = new Float64Array(H);
  for (let t = xs.length - 1; t >= 0; t--) {
    const { i, f, g, o, c } = s[t];
    const cPrev = t > 0 ? s[t - 1].c : new Float64Array(H);
    const tc = c.map(Math.tanh);
    const dcTotal = dc.map((v, k) => v + dh[k] * o[k] * (1 - tc[k] ** 2));
    const dz = new Float64Array(4 * H);
    for (let k = 0; k < H; k++) {
      dz[k] = dcTotal[k] * g[k] * i[k] * (1 - i[k]);
      dz[H + k] = dcTotal[k] * cPrev[k] * f[k] * (1 - f[k]);
      dz[2 * H + k] = dcTotal[k] * i[k] * (1 - g[k] ** 2);
      dz[3 * H + k] = dh[k] * tc[k] * o[k] * (1 - o[k]);
    }
    const dx = new Float64Array(D);
    for (let r = 0; r < 4 * H; r++) for (let col = 0; col < D; col++) dx[col] += w.wih[r * D + col] * dz[r];
    grads[t] = dx;
    const prev = new Float64Array(H);
    for (let r = 0; r < 4 * H; r++) for (let col = 0; col < H; col++) prev[col] += w.whh[r * H + col] * dz[r];
    dh = prev;
    dc = dcTotal.map((v, k) => v * f[k]);
  }
  return grads;
}

export const norm = (v: ArrayLike<number>) => Math.sqrt(Array.from(v).reduce((s, x) => s + x * x, 0));

/**
 * Seeded random weights for the gradient panel: entries uniform in ±scale/√hidden (PyTorch's
 * default initialisation when scale = 1). For the LSTM, the forget-gate biases are then set to
 * `forgetBias` (split equally between the two bias vectors, as both are added).
 */
export function randomRnn(input: number, hidden: number, scale: number, seed: number): RnnWeights {
  const r = mulberry32(seed);
  const k = scale / Math.sqrt(hidden);
  const u = (n: number) => Float64Array.from({ length: n }, () => (2 * r() - 1) * k);
  return { input, hidden, wih: u(hidden * input), whh: u(hidden * hidden), bih: u(hidden), bhh: u(hidden) };
}

export function randomLstm(input: number, hidden: number, scale: number, forgetBias: number, seed: number): LstmWeights {
  const r = mulberry32(seed);
  const k = scale / Math.sqrt(hidden);
  const u = (n: number) => Float64Array.from({ length: n }, () => (2 * r() - 1) * k);
  const w = { input, hidden, wih: u(4 * hidden * input), whh: u(4 * hidden * hidden), bih: u(4 * hidden), bhh: u(4 * hidden) };
  for (let j = hidden; j < 2 * hidden; j++) {
    w.bih[j] = forgetBias / 2;
    w.bhh[j] = forgetBias / 2;
  }
  return w;
}

export function randomInputs(steps: number, dim: number, seed: number) {
  const r = mulberry32(seed);
  // Standard normal values (Box–Muller), so the inputs look like typical embeddings.
  const normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  return Array.from({ length: steps }, () => Float64Array.from({ length: dim }, normal));
}

/* ---------- Attention ---------- */

export function softmax(z: ArrayLike<number>) {
  const m = Math.max(...Array.from(z));
  const e = Array.from(z, (v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

/**
 * Scaled dot-product attention for one query: weights = softmax(K·q / √d), output = Σ weights·V.
 * With scaled = false the √d is left out.
 */
export function attend(q: ArrayLike<number>, keys: ArrayLike<number>[], values: ArrayLike<number>[], scaled = true) {
  const d = q.length;
  const scores = keys.map((k) => {
    let s = 0;
    for (let j = 0; j < d; j++) s += q[j] * k[j];
    return scaled ? s / Math.sqrt(d) : s;
  });
  const weights = softmax(scores);
  const dv = values[0]?.length ?? 0;
  const output = new Float64Array(dv);
  values.forEach((v, t) => {
    for (let j = 0; j < dv; j++) output[j] += weights[t] * v[j];
  });
  return { scores, weights, output };
}

/* ---------- Helpers the lab and the tests share ---------- */

/** P(positive) after each word for a reader with a linear head on its hidden state. */
export function readerProbabilities(w: RnnWeights, headW: ArrayLike<number>, headB: number, kind: "rnn" | "lstm", xs: ArrayLike<number>[]) {
  const hs = kind === "rnn" ? rnnForward(w, xs) : lstmForward(w, xs).map((s) => s.h);
  return hs.map((h) => {
    let z = headB;
    for (let j = 0; j < h.length; j++) z += h[j] * headW[j];
    return 1 / (1 + Math.exp(-z));
  });
}

export const GRADIENT_STEPS = 40;

/**
 * Size of d(sum of the last hidden state)/d(input t) for every t: seeded random weights (seed 1),
 * 40 standard-normal inputs of 16 numbers (seed 3) and 32 hidden units.
 */
export function gradientReach(kind: "rnn" | "lstm", scale: number, forgetBias: number) {
  const xs = randomInputs(GRADIENT_STEPS, 16, 3);
  const g = kind === "rnn" ? rnnInputGradients(randomRnn(16, 32, scale, 1), xs) : lstmInputGradients(randomLstm(16, 32, scale, forgetBias, 1), xs);
  return g.map(norm);
}
