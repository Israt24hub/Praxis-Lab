/*
 * Evaluation metrics for the "NLP evaluation and practical applications" lab: precision, recall
 * and F1 per class for a binary classifier, BLEU exactly as sacrebleu computes it (13a tokenisation,
 * clipped n-gram counts up to 4, brevity penalty, "exp" smoothing), and ROUGE-1/2/L as Google's
 * rouge-score computes them (no stemming). Checked against scikit-learn, sacrebleu and rouge-score
 * in tests/nlp.test.ts.
 */

/* ---------- Classification ---------- */

export function binaryReport(truth: number[], pred: number[]) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  truth.forEach((t, i) => {
    if (t === 1 && pred[i] === 1) tp++;
    else if (t === 0 && pred[i] === 1) fp++;
    else if (t === 1) fn++;
    else tn++;
  });
  const prf = (tpc: number, fpc: number, fnc: number) => {
    const precision = tpc + fpc ? tpc / (tpc + fpc) : 0;
    const recall = tpc + fnc ? tpc / (tpc + fnc) : 0;
    return { precision, recall, f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0, support: tpc + fnc };
  };
  const positive = prf(tp, fp, fn);
  const negative = prf(tn, fn, fp);
  return { tp, fp, fn, tn, accuracy: (tp + tn) / truth.length, positive, negative, macroF1: (positive.f1 + negative.f1) / 2 };
}

/* ---------- BLEU (sacrebleu) ---------- */

/** sacrebleu's default "13a" tokeniser (the mteval-v13a rules used by WMT). */
export function tokenize13a(line: string) {
  let l = line.replaceAll("<skipped>", "").replaceAll("-\n", "").replaceAll("\n", " ");
  if (l.includes("&")) l = l.replaceAll("&quot;", '"').replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">");
  l = ` ${l} `;
  l = l.replace(/([{-~[-` -&(-+:-@/])/g, " $1 ");
  l = l.replace(/([^0-9])([.,])/g, "$1 $2 ");
  l = l.replace(/([.,])([^0-9])/g, " $1 $2");
  l = l.replace(/([0-9])(-)/g, "$1 $2 ");
  return l.split(/\s+/).filter(Boolean);
}

const ngramCounts = (toks: string[], n: number) => {
  const c = new Map<string, number>();
  for (let i = 0; i + n <= toks.length; i++) {
    const g = toks.slice(i, i + n).join(" ");
    c.set(g, (c.get(g) ?? 0) + 1);
  }
  return c;
};

export interface BleuStats {
  correct: number[];
  total: number[];
  sysLen: number;
  refLen: number;
}

/** Sufficient statistics for one hypothesis against its references (closest reference length, shorter on ties). */
export function bleuStats(hyp: string, refs: string[]): BleuStats {
  const h = tokenize13a(hyp);
  const rs = refs.map(tokenize13a);
  let refLen = rs[0].length;
  for (const r of rs) {
    const d = Math.abs(r.length - h.length);
    const best = Math.abs(refLen - h.length);
    if (d < best || (d === best && r.length < refLen)) refLen = r.length;
  }
  const correct: number[] = [];
  const total: number[] = [];
  for (let n = 1; n <= 4; n++) {
    const hc = ngramCounts(h, n);
    const maxRef = new Map<string, number>();
    for (const r of rs) for (const [g, c] of ngramCounts(r, n)) maxRef.set(g, Math.max(maxRef.get(g) ?? 0, c));
    let m = 0;
    for (const [g, c] of hc) m += Math.min(c, maxRef.get(g) ?? 0);
    correct.push(m);
    total.push(Math.max(0, h.length - n + 1));
  }
  return { correct, total, sysLen: h.length, refLen };
}

export function computeBleu(s: BleuStats, smooth: "exp" | "none" = "exp", effectiveOrder = false) {
  const bp = s.sysLen < s.refLen ? (s.sysLen > 0 ? Math.exp(1 - s.refLen / s.sysLen) : 0) : 1;
  const precisions = [0, 0, 0, 0];
  if (!s.correct.some(Boolean)) return { score: 0, precisions, bp };
  let smoothMteval = 1;
  let eff = 4;
  for (let n = 1; n <= 4; n++) {
    if (s.total[n - 1] === 0) break;
    if (effectiveOrder) eff = n;
    if (s.correct[n - 1] === 0) {
      if (smooth === "exp") {
        smoothMteval *= 2;
        precisions[n - 1] = 100 / (smoothMteval * s.total[n - 1]);
      }
    } else precisions[n - 1] = (100 * s.correct[n - 1]) / s.total[n - 1];
  }
  const log = (p: number) => (p === 0 ? -9999999999 : Math.log(p));
  const score = bp * Math.exp(precisions.slice(0, eff).reduce((a, p) => a + log(p), 0) / eff);
  return { score, precisions, bp };
}

/** sacrebleu.sentence_bleu: "exp" smoothing and effective order. */
export const sentenceBleu = (hyp: string, refs: string[]) => computeBleu(bleuStats(hyp, refs), "exp", true);

/** sacrebleu.corpus_bleu with one reference per hypothesis. */
export function corpusBleu(hyps: string[], refs: string[]) {
  const sum: BleuStats = { correct: [0, 0, 0, 0], total: [0, 0, 0, 0], sysLen: 0, refLen: 0 };
  hyps.forEach((h, i) => {
    const s = bleuStats(h, [refs[i]]);
    for (let n = 0; n < 4; n++) {
      sum.correct[n] += s.correct[n];
      sum.total[n] += s.total[n];
    }
    sum.sysLen += s.sysLen;
    sum.refLen += s.refLen;
  });
  return computeBleu(sum, "exp", false);
}

/* ---------- ROUGE (rouge-score) ---------- */

export const tokenizeRouge = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((t) => /^[a-z0-9]+$/.test(t));

const fm = (p: number, r: number) => (p + r > 0 ? (2 * p * r) / (p + r) : 0);

export function rougeN(target: string, prediction: string, n: number) {
  const t = ngramCounts(tokenizeRouge(target), n);
  const p = ngramCounts(tokenizeRouge(prediction), n);
  let overlap = 0;
  for (const [g, c] of t) overlap += Math.min(c, p.get(g) ?? 0);
  const tc = [...t.values()].reduce((a, b) => a + b, 0);
  const pc = [...p.values()].reduce((a, b) => a + b, 0);
  const precision = overlap / Math.max(pc, 1);
  const recall = overlap / Math.max(tc, 1);
  return { precision, recall, fmeasure: fm(precision, recall) };
}

export function rougeL(target: string, prediction: string) {
  const t = tokenizeRouge(target);
  const p = tokenizeRouge(prediction);
  if (!t.length || !p.length) return { precision: 0, recall: 0, fmeasure: 0 };
  const table = Array.from({ length: t.length + 1 }, () => new Array<number>(p.length + 1).fill(0));
  for (let i = 1; i <= t.length; i++)
    for (let j = 1; j <= p.length; j++) table[i][j] = t[i - 1] === p[j - 1] ? table[i - 1][j - 1] + 1 : Math.max(table[i - 1][j], table[i][j - 1]);
  const lcs = table[t.length][p.length];
  const precision = lcs / p.length;
  const recall = lcs / t.length;
  return { precision, recall, fmeasure: fm(precision, recall) };
}

/* ---------- The lab's generation example (invented sentences) ---------- */

export const REFERENCE = "The new library opens on Monday and stays open until nine in the evening.";
export const CANDIDATES: [string, string][] = [
  ["The new library opens on Monday and stays open until nine in the evening.", "Identical"],
  ["From Monday, the new library is open each day until 9 pm.", "Same meaning, other words"],
  ["Monday the library opens new and stays open until nine in evening the.", "Same words, scrambled"],
  ["The new library opens on Monday.", "True but incomplete"],
  ["The new library closes on Monday and stays closed until nine in the evening.", "Opposite meaning"],
  ["Opening hours are not known yet.", "Unrelated"],
];
