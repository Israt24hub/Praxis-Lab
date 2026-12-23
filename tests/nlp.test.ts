/*
 * Path E (Natural Language Processing) labs. The text maths must match the libraries the lessons
 * name (reference values in tests/fixtures/text-reference.json, made by
 * tests/fixtures/make_text_fixtures.py), and every number a lesson quotes must come out of the lab code.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { applyBpe, countWords, learnBpe, truncateBpe, wordPiece } from "../src/lib/bpe.ts";
import { countRows, fitFeatures, fitIdf, tfidfRows, trainLogistic } from "../src/lib/bow.ts";
import { fixCp1252, nfkc, porterStem, STOP_WORDS, stripAccents, words } from "../src/lib/text.ts";

const close = (a: number, b: number, tol: number, msg?: string) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} ${a} vs ${b}`);
const json = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const ref = json("./fixtures/text-reference.json");
const polarity = json("../public/datasets/sentence-polarity.json");
const train: string[] = polarity.sentences.filter((_: string, i: number) => polarity.split[i] === "t");

describe("preprocessing matches Python", () => {
  const p = ref.preprocessing;
  it("scikit-learn's stop words", () => {
    assert.deepEqual([...STOP_WORDS].sort(), p.stopWords);
  });
  it("the word tokeniser matches the Python regex", () => {
    assert.deepEqual(p.sentences200.flatMap(words), p.words);
  });
  it("NLTK's Porter stemmer (Martin's extensions) on every word of the data", () => {
    const wrong = Object.entries(p.porter as Record<string, string>).filter(([w, s]) => porterStem(w) !== s);
    assert.deepEqual(wrong.slice(0, 10), []);
    assert.equal(Object.keys(p.porter).length, 19052);
  });
  it("unicodedata NFKC, accent stripping and the Windows-1252 repair", () => {
    for (const [s, v] of Object.entries(p.nfkc as Record<string, string>)) assert.equal(nfkc(s), v, s);
    for (const [s, v] of Object.entries(p.stripAccents as Record<string, string>)) assert.equal(stripAccents(s), v, s);
    for (const [s, v] of Object.entries(p.c1Fixed as Record<string, string>)) assert.equal(fixCp1252(s), v);
    assert.equal(polarity.sentences.filter((s: string) => /[\u0080-\u009f]/.test(s)).length, p.c1Count);
  });
});

describe("BPE matches subword-nmt", () => {
  const counts = countWords(train);
  const model = learnBpe(counts, 3000);
  it("the same 3,000 merges in the same order", () => {
    assert.equal(model.merges.length, 3000);
    const firstDiff = model.merges.findIndex((m, i) => m[0] !== ref.bpe.merges[i][0] || m[1] !== ref.bpe.merges[i][1]);
    assert.equal(firstDiff, -1, `first difference at merge ${firstDiff}`);
  });
  it("the same segmentation of unseen test words, with 3,000 and 500 merges", () => {
    for (const [w, seg] of Object.entries(ref.bpe.segment as Record<string, string[]>)) assert.deepEqual(applyBpe(w, model.ranks), seg, w);
    const m500 = truncateBpe(model, 500);
    for (const [w, seg] of Object.entries(ref.bpe.segment500 as Record<string, string[]>)) assert.deepEqual(applyBpe(w, m500.ranks), seg, w);
  });
});

describe("WordPiece matches Hugging Face tokenizers", () => {
  it("greedy longest-match-first with the shipped vocabulary", () => {
    const vocab = new Set<string>(json("../public/datasets/wordpiece-vocab.json").vocab);
    for (const [w, seg] of Object.entries(ref.wordpiece.segment as Record<string, string[]>)) assert.deepEqual(wordPiece(w, vocab), seg, w);
  });
});

describe("bag of words and TF-IDF match scikit-learn", () => {
  const ws = (s: string) => s.split(" ").filter(Boolean);
  const docs = train.map(ws);
  for (const [name, opts] of [
    ["uni", { ngramRange: [1, 1] as [number, number], minDf: 1 }],
    ["bi2", { ngramRange: [1, 2] as [number, number], minDf: 2 }],
  ] as const) {
    it(`TfidfVectorizer, ${name === "uni" ? "words" : "words and pairs, min_df 2"}`, () => {
      const r = ref.bow[name];
      const f = fitFeatures(docs, opts);
      assert.equal(f.terms.length, r.nTerms);
      assert.deepEqual(f.terms.filter((_, i) => i % 50 === 0), r.termsSample);
      const counts = countRows(docs, f);
      const idf = fitIdf(counts, f.terms.length);
      idf.filter((_, i) => i % 50 === 0).forEach((v, i) => close(v, r.idfSample[i], 1e-12));
      const X = tfidfRows(counts, idf);
      r.rows.forEach((row: { idx: number[]; val: number[] }, k: number) => {
        const mine = X[k * r.rowEvery];
        const sorted = row.idx.map((j, i) => [j, row.val[i]]).sort((a, b) => a[0] - b[0]);
        assert.deepEqual(Array.from(mine.idx), sorted.map(([j]) => j));
        mine.val.forEach((v, i) => close(v, sorted[i][1], 1e-12));
      });
    });
  }
  it("binary counts", () => {
    const f = fitFeatures(docs.slice(0, 300), { binary: true });
    const rows = countRows(docs.slice(0, 300), f);
    assert.equal(f.terms.length, ref.bow.binary300.nTerms);
    assert.equal(rows.reduce((s, r) => s + r.idx.length, 0), ref.bow.binary300.nnz);
    assert.deepEqual(Array.from(rows[7].idx), ref.bow.binary300.row7);
    assert.ok(rows.every((r) => r.val.every((v) => v === 1)));
  });
  it("logistic regression: 50 full-batch Adam steps match torch.optim.Adam", () => {
    const t = ref.bow.train1000;
    const d = docs.slice(0, 1000);
    const f = fitFeatures(d);
    const counts = countRows(d, f);
    const X = tfidfRows(counts, fitIdf(counts, f.terms.length));
    const y = polarity.labels
      .split("")
      .filter((_: string, i: number) => polarity.split[i] === "t")
      .slice(0, 1000)
      .map(Number);
    const m = trainLogistic(X, y, f.terms.length, { steps: t.steps, lr: t.lr, l2: t.l2 });
    m.w.forEach((v, j) => close(v, t.w[j], 1e-9, `w${j}`));
    close(m.b, t.b, 1e-9, "b");
  });
});

/* ---------- Vocabulary, embeddings, sequence models, metrics ---------- */

import { buildVocab, coverage, decode, encode, padBatch, PAD, UNK } from "../src/lib/vocab.ts";
import { analogy, neighbours, parseVectors, pca2, sentenceVector, similarity, unitRow } from "../src/lib/embeddings.ts";
import { attend, lstmForward, lstmInputGradients, rnnForward, rnnInputGradients, type LstmWeights } from "../src/lib/sequence.ts";
import { binaryReport, corpusBleu, rougeL, rougeN, sentenceBleu, tokenize13a } from "../src/lib/nlp-metrics.ts";
import { correct, fitTextClassifier, polaritySplit, predictions } from "../src/lib/text-classifier.ts";
import { isNegation } from "../src/lib/text.ts";

describe("vocabulary and token IDs", () => {
  const v = buildVocab([["the", "cat", "sat"], ["the", "dog", "sat"], ["a", "cat"]], 2);
  it("puts the specials first, then words by count (ties alphabetical)", () => {
    assert.deepEqual(v.itos, ["[PAD]", "[UNK]", "[BOS]", "[EOS]", "cat", "sat", "the"]);
  });
  it("maps unseen words to [UNK] and round-trips the rest", () => {
    assert.deepEqual(encode(["the", "bird", "sat"], v, { bos: true, eos: true }), [2, 6, UNK, 5, 3]);
    assert.deepEqual(decode([6, 4, 1], v), ["the", "cat", "[UNK]"]);
  });
  it("pads, masks and truncates on either side", () => {
    const b = padBatch([[5, 6, 7], [8]], {});
    assert.deepEqual(b.ids, [[5, 6, 7], [8, PAD, PAD]]);
    assert.deepEqual(b.mask, [[1, 1, 1], [1, 0, 0]]);
    const l = padBatch([[5, 6, 7], [8]], { side: "left", maxLength: 2, truncateFrom: "left" });
    assert.deepEqual(l.ids, [[6, 7], [PAD, 8]]);
    assert.deepEqual(l.mask, [[1, 1], [0, 1]]);
    assert.equal(l.truncated, 1);
  });
  it("counts unknown tokens", () => {
    const c = coverage(v, [["the", "bird"], ["cat"]]);
    assert.deepEqual([c.tokens, c.unknown, c.sentenceRate], [3, 1, 0.5]);
  });
});

describe("word vectors match gensim", () => {
  const e = ref.embeddings;
  const wv = parseVectors(json("../public/datasets/word-vectors.json"));
  it("cosine similarity", () => {
    for (const [pair, s] of Object.entries(e.similarity as Record<string, number>)) {
      const [a, b] = pair.split(" ");
      close(similarity(wv, a, b)!, s, 1e-6, pair);
    }
  });
  it("nearest neighbours, in order", () => {
    for (const [w, list] of Object.entries(e.neighbours as Record<string, [string, number][]>)) {
      const mine = neighbours(wv, w, 10)!;
      assert.deepEqual(mine.map((n) => n.word), list.map((n) => n[0]), w);
      mine.forEach((n, k) => close(n.similarity, list[k][1], 1e-6, w));
    }
  });
  it("analogies (most_similar with positive and negative words)", () => {
    for (const [q, list] of Object.entries(e.analogy as Record<string, [string, number][]>)) {
      const [a, b, c] = q.split(" ");
      assert.deepEqual(analogy(wv, a, b, c, 5)!.map((n) => n.word), list.map((n) => n[0]), q);
    }
  });
  it("PCA to two dimensions matches scikit-learn, signs included", () => {
    const rows = (e.pca.words as string[]).map((w) => Array.from(wv.data.subarray(wv.index.get(w)! * wv.dim, (wv.index.get(w)! + 1) * wv.dim)));
    const p = pca2(rows);
    p.points.forEach((pt, i) => pt.forEach((v, k) => close(v, e.pca.points[i][k], 1e-6, `pca ${i}`)));
  });
  it("averaging a sentence skips and lists unknown words", () => {
    const s = sentenceVector(wv, ["good", "zzzz", "film"]);
    assert.deepEqual([s.known, s.unknown], [2, ["zzzz"]]);
    const g = wv.index.get("good")!;
    const f = wv.index.get("film")!;
    close(s.vector[3], (wv.data[g * wv.dim + 3] + wv.data[f * wv.dim + 3]) / 2, 1e-12);
    assert.ok(unitRow(wv, g).length === wv.dim);
  });
});

describe("RNN, LSTM and attention match PyTorch", () => {
  const s = ref.sequence;
  const weights = (kind: "rnn" | "lstm"): LstmWeights => {
    const w = s[kind].weights;
    return { input: s.D, hidden: s.H, wih: Float64Array.from(w.weight_ih_l0), whh: Float64Array.from(w.weight_hh_l0), bih: Float64Array.from(w.bias_ih_l0), bhh: Float64Array.from(w.bias_hh_l0) };
  };
  it("forward passes", () => {
    rnnForward(weights("rnn"), s.x).forEach((h, t) => h.forEach((v, k) => close(v, s.rnn.hs[t][k], 1e-12)));
    lstmForward(weights("lstm"), s.x).forEach((st, t) => st.h.forEach((v, k) => close(v, s.lstm.hs[t][k], 1e-12)));
  });
  it("backpropagation through time: d(sum h_T)/dx_t equals autograd", () => {
    rnnInputGradients(weights("rnn"), s.x).forEach((g, t) => g.forEach((v, k) => close(v, s.rnn.grad[t][k], 1e-12, `rnn t=${t}`)));
    lstmInputGradients(weights("lstm"), s.x).forEach((g, t) => g.forEach((v, k) => close(v, s.lstm.grad[t][k], 1e-12, `lstm t=${t}`)));
  });
  it("scaled dot-product attention", () => {
    const a = attend(s.attention.q, s.attention.K, s.attention.V);
    a.weights.forEach((v, k) => close(v, s.attention.weights[k], 1e-12));
    a.output.forEach((v, k) => close(v, s.attention.output[k], 1e-12));
  });
});

describe("the trained readers reproduce PyTorch on the whole test split", () => {
  const models = json("../public/datasets/sequence-models.json");
  const seqRef = json("./fixtures/sequence-reference.json");
  const wv = parseVectors(json("../public/datasets/word-vectors.json"));
  const { labels, test } = polaritySplit(polarity);
  for (const kind of ["rnn", "lstm"] as const) {
    it(`${kind}: logits and test accuracy`, () => {
      const m = models[kind];
      const w = { input: m.input, hidden: m.hidden, wih: Float64Array.from(m.wih), whh: Float64Array.from(m.whh), bih: Float64Array.from(m.bih), bhh: Float64Array.from(m.bhh) };
      let ok = 0;
      test.forEach((i, k) => {
        const xs = words(polarity.sentences[i])
          .map((t) => wv.index.get(t))
          .filter((j): j is number => j !== undefined)
          .map((j) => wv.data.subarray(j * wv.dim, (j + 1) * wv.dim));
        const hs = kind === "rnn" ? rnnForward(w, xs) : lstmForward(w, xs).map((st) => st.h);
        const last = hs.at(-1);
        const z = last ? last.reduce((acc, h, j) => acc + h * m.headW[j], m.headB) : m.headB;
        close(z, seqRef[kind].testLogits[k], 1e-6, `${kind} ${k}`);
        if (k === 0) hs.forEach((h, t) => h.forEach((v, j) => close(v, seqRef[kind].steps0[t][j], 1e-6)));
        ok += (z > 0 ? 1 : 0) === labels[i] ? 1 : 0;
      });
      assert.equal(ok / test.length, seqRef[kind].testAccuracy);
      assert.equal(ok, kind === "rnn" ? 1344 : 1484);
    });
  }
});

describe("evaluation metrics match scikit-learn, sacrebleu and rouge-score", () => {
  const m = ref.metrics;
  it("precision, recall and F1 per class", () => {
    const r = binaryReport(m.truth, m.pred);
    [r.negative, r.positive].forEach((c, k) => {
      close(c.precision, m.precision[k], 1e-12);
      close(c.recall, m.recall[k], 1e-12);
      close(c.f1, m.f1[k], 1e-12);
      assert.equal(c.support, m.support[k]);
    });
  });
  it("13a tokenisation", () => {
    [...m.candidates, "Prices: $4.50, 1,000 items - e.g. (big) [x] & 3-4 'quotes'?"].forEach((c: string, k: number) => assert.deepEqual(tokenize13a(c), m.tokens13a[k]));
  });
  it("sentence and corpus BLEU", () => {
    m.candidates.forEach((c: string, k: number) => close(sentenceBleu(c, [m.reference]).score, m.sentenceBleu[k], 1e-9, c));
    close(corpusBleu(m.candidates, m.candidates.map(() => m.reference)).score, m.corpusBleu, 1e-9);
  });
  it("ROUGE-1, ROUGE-2 and ROUGE-L", () => {
    m.candidates.forEach((c: string, k: number) => {
      const got = { rouge1: rougeN(m.reference, c, 1), rouge2: rougeN(m.reference, c, 2), rougeL: rougeL(m.reference, c) };
      for (const key of ["rouge1", "rouge2", "rougeL"] as const) {
        const [p, r, f] = m.rouge[k][key];
        close(got[key].precision, p, 1e-12, key);
        close(got[key].recall, r, 1e-12, key);
        close(got[key].fmeasure, f, 1e-12, key);
      }
    });
  });
});

describe("lesson numbers: the sentence classifier", () => {
  const { labels, train, test } = polaritySplit(polarity);
  const texts = (ix: number[]) => ix.map((i) => polarity.sentences[i] as string);
  const yTrain = train.map((i) => labels[i]);
  const yTest = test.map((i) => labels[i]);
  const fit = (o: Parameters<typeof fitTextClassifier>[2]) => fitTextClassifier(texts(train), yTrain, o);
  const stop = (s: string) => words(s).filter((w) => !STOP_WORDS.has(w));
  const keepNeg = (s: string) => words(s).filter((w) => !STOP_WORDS.has(w) || isNegation(w));

  it("the split: 8,530 training and 2,132 test sentences, half positive", () => {
    assert.deepEqual([train.length, test.length, labels.filter(Boolean).length], [8530, 2132, 5331]);
  });
  it("bag-of-words baselines (correct out of 2,132)", () => {
    const got = {
      tfidf: correct(predictions(fit({ tokenize: words }).scores(texts(test))), yTest),
      counts: correct(predictions(fit({ tokenize: words, weighting: "counts" }).scores(texts(test))), yTest),
      binary: correct(predictions(fit({ tokenize: words, weighting: "binary" }).scores(texts(test))), yTest),
      bigrams: correct(predictions(fit({ tokenize: words, ngramRange: [1, 2], minDf: 2 }).scores(texts(test))), yTest),
    };
    assert.deepEqual(got, { tfidf: 1621, counts: 1650, binary: 1643, bigrams: 1629 });
  });
  it("stop-word removal: almost half the tokens go, accuracy barely moves, 300 predictions flip", () => {
    const raw = predictions(fit({ tokenize: words }).scores(texts(test)));
    const st = predictions(fit({ tokenize: stop }).scores(texts(test)));
    const kn = predictions(fit({ tokenize: keepNeg }).scores(texts(test)));
    const removed = test.reduce((a, i) => a + words(polarity.sentences[i]).length - stop(polarity.sentences[i]).length, 0);
    const all = test.reduce((a, i) => a + words(polarity.sentences[i]).length, 0);
    assert.equal(Math.round((1000 * removed) / all) / 10, 46.7);
    assert.deepEqual([correct(raw, yTest), correct(st, yTest), correct(kn, yTest)], [1621, 1627, 1635]);
    const flips = raw.map((p, k) => (p !== st[k] ? k : -1)).filter((k) => k >= 0);
    assert.deepEqual([flips.length, flips.filter((k) => st[k] === yTest[k]).length], [300, 153]);
  });
  it("negated sentences are the weak slice; product reviews barely beat always-positive", () => {
    const m = fit({ tokenize: words });
    const pred = predictions(m.scores(texts(test)));
    const neg = test.map((i, k) => (words(polarity.sentences[i]).some(isNegation) ? k : -1)).filter((k) => k >= 0);
    assert.deepEqual([neg.length, neg.filter((k) => pred[k] === yTest[k]).length], [559, 397]);
    const products = json("../public/datasets/product-reviews.json");
    const py = Array.from(products.labels as string, Number);
    const pp = predictions(m.scores(products.sentences));
    assert.deepEqual([py.length, py.filter(Boolean).length, correct(pp, py), pp.filter(Boolean).length], [1699, 1065, 1073, 651]);
  });
});

/* ---------- Numbers quoted in the Path E lessons ---------- */

import * as gpt2 from "gpt-tokenizer/encoding/r50k_base";
import * as gpt4 from "gpt-tokenizer/encoding/cl100k_base";
import { bpeTokens, byteLevelTokens, characters, wordPieceTokens, wordsAndPunctuation } from "../src/lib/tokenizers.ts";
import { bpeVocabulary } from "../src/lib/bpe.ts";
import { countRows as bowCounts, fitFeatures as bowFeatures, fitIdf as bowIdf, tfidfRows as bowTfidf, topTerms } from "../src/lib/bow.ts";
import { cosine, nearestTo, projectOnto, row } from "../src/lib/embeddings.ts";
import { gradientReach, readerProbabilities } from "../src/lib/sequence.ts";
import { CANDIDATES, REFERENCE } from "../src/lib/nlp-metrics.ts";
import { averagedVectorClassifier } from "../src/lib/text-classifier.ts";

const split = polaritySplit(polarity);
const trainText = split.train.map((i) => polarity.sentences[i] as string);
const testText = split.test.map((i) => polarity.sentences[i] as string);
const yTrain = split.train.map((i) => split.labels[i]);
const yTest = split.test.map((i) => split.labels[i]);
const tfidfModel = fitTextClassifier(trainText, yTrain, { tokenize: words });
const vectors = parseVectors(json("../public/datasets/word-vectors.json"));
const pct1 = (v: number) => Math.round(v * 1000) / 10;

describe("lesson numbers: text preprocessing", () => {
  it("52 sentences with control characters, a 318-word stop list with negations", () => {
    assert.equal(polarity.sentences.filter((s: string) => /[\u0080-\u009f]/.test(s)).length, 52);
    assert.equal(STOP_WORDS.size, 318);
    for (const w of ["not", "no", "never", "nor", "cannot", "very", "too"]) assert.ok(STOP_WORDS.has(w), w);
  });
  it("the worked example and the presets", () => {
    const s = "it's not life-affirming \u0097 its vulgar and mean , but i liked it .";
    assert.ok(polarity.sentences.includes(s));
    const w = words(fixCp1252(s));
    assert.equal(w.length, 12);
    const stop = w.filter((t) => !STOP_WORDS.has(t));
    assert.deepEqual(stop, ["it's", "life", "affirming", "vulgar", "mean", "liked"]);
    assert.deepEqual(w.filter((t) => !STOP_WORDS.has(t) || isNegation(t)), ["it's", "not", "life", "affirming", "vulgar", "mean", "liked"]);
    assert.deepEqual(stop.map(porterStem), ["it'", "life", "affirm", "vulgar", "mean", "like"]);
    assert.equal(fixCp1252("\u0097"), "\u2014");
    assert.equal(nfkc("The ﬁlm's naïve café scene is ＦＵＮ"), "The film's naïve café scene is FUN");
    assert.equal(stripAccents("naïve café"), "naive cafe");
    const neg = words("This is not a good film, and I would never watch it again.".toLowerCase()).filter((t) => !STOP_WORDS.has(t));
    assert.deepEqual(neg, ["good", "film", "watch"]);
    assert.deepEqual(["acting", "acted", "general", "generous"].map(porterStem), ["act", "act", "gener", "gener"]);
  });
});

describe("lesson numbers: tokenization", () => {
  const bpe = learnBpe(countWords(trainText), 3000);
  const wp = new Set<string>(json("../public/datasets/wordpiece-vocab.json").vocab);
  const plain = "The unbelievably good screenplay made the filmmakers cry.";
  const long = "antidisestablishmentarianism and pneumonoultramicroscopicsilicovolcanoconiosis";
  const emoji = "naïve café 😀 ½ price on 2026-12-23";
  it("token counts for the presets", () => {
    assert.deepEqual(
      [characters(plain).length, wordsAndPunctuation(plain).length, bpeTokens(plain, bpe).length, wordPieceTokens(plain, wp).length, gpt2.encode(plain).length, gpt4.encode(plain).length],
      [57, 9, 12, 13, 9, 10],
    );
    assert.deepEqual([bpeTokens(long, bpe).length, wordPieceTokens(long, wp).length, gpt2.encode(long).length, gpt4.encode(long).length], [36, 33, 20, 22]);
    assert.deepEqual([0, 50, 300, 3000].map((n) => bpeTokens(plain, truncateBpe(bpe, n)).length), [50, 38, 24, 12]);
  });
  it("merges and segmentations", () => {
    assert.deepEqual(bpe.merges.slice(0, 4), [["t", "h"], ["i", "n"], ["a", "n"], ["th", "e</w>"]]);
    assert.deepEqual(bpe.frequencies.slice(0, 3), [16622, 12459, 9685]);
    assert.equal(bpeVocabulary(truncateBpe(bpe, 0), countWords(trainText)).size, 134);
    assert.equal(bpeVocabulary(bpe, countWords(trainText)).size, 3134);
    assert.equal(bpeTokens(plain, bpe).join(" "), "the un@@ believ@@ ably good screenplay made the filmmakers c@@ ry .");
    assert.equal(wordPieceTokens(plain, wp).join(" "), "the un ##bel ##ie ##v ##ably good screenplay made the filmmakers cry .");
    assert.equal(wp.size, 4000);
    const e = wordPieceTokens(emoji, wp);
    assert.deepEqual(e.slice(3, 7), ["c", "##af", "##é", "[UNK]"]);
    assert.equal(e.filter((t) => t === "[UNK]").length, 1);
  });
  it("the toy BPE worked example", () => {
    const toy = learnBpe(new Map([["low", 5], ["lower", 2], ["newest", 6], ["widest", 3]]), 3);
    assert.deepEqual(toy.merges, [["s", "t</w>"], ["e", "st</w>"], ["l", "o"]]);
    assert.deepEqual(toy.frequencies, [9, 9, 7]);
    assert.deepEqual(applyBpe("lowest", toy.ranks), ["lo", "w", "est"]);
  });
  it("GPT-2 and GPT-4 details", () => {
    assert.equal(gpt2.vocabularySize, 50257);
    assert.deepEqual(["hello", " hello", "HELLO"].map((s) => gpt2.encode(s).length), [1, 1, 3]);
    assert.deepEqual(byteLevelTokens("2026", gpt4).groups.map((g) => g.text), ["202", "6"]);
    const g = byteLevelTokens("café 😀", gpt2);
    assert.ok(g.groups.some((x) => x.text === " 😀" && x.ids.length === 2));
  });
});

describe("lesson numbers: vocabulary and token IDs", () => {
  const trainTok = trainText.map(words);
  const testTok = testText.map(words);
  it("vocabulary size against unknown test words", () => {
    const rows = [1, 2, 5, 20].map((k) => {
      const v = buildVocab(trainTok, k);
      const c = coverage(v, testTok);
      return [v.itos.length, Math.round(c.rate * 10000) / 100, pct1(c.sentenceRate)];
    });
    assert.deepEqual(rows, [
      [17123, 5.2, 54.3],
      [8909, 8.71, 71.2],
      [3864, 15.53, 87.2],
      [938, 30.26, 98],
    ]);
    assert.equal(coverage(buildVocab([...trainTok, ...testTok], 1), testTok).rate, 0);
  });
  it("the encoded sentence and the padded batch", () => {
    const v = buildVocab(trainTok, 2);
    const s = "The cinematographer's work is breathtaking, but the script is dreadful.";
    assert.deepEqual(encode(words(s.toLowerCase()), v, { bos: true, eos: true }), [2, 4, 1, 79, 9, 2496, 14, 4, 150, 9, 2920, 3]);
    const pieces = bpeTokens(s, learnBpe(countWords(trainText), 3000));
    assert.equal(pieces.length, 19);
    const b = padBatch(
      [s.toLowerCase(), "a gripping , funny film .", "the plot is thin but the acting is superb and the music lingers ."].map((x) => encode(words(x), v, { bos: true, eos: true })),
      { maxLength: 12 },
    );
    assert.deepEqual(b.ids[1], [2, 5, 900, 67, 17, 3, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(b.ids[2], [2, 4, 118, 9, 531, 14, 4, 205, 9, 2416, 6, 4]);
    assert.deepEqual([b.length, b.truncated], [12, 1]);
  });
});

describe("lesson numbers: word and sentence representations", () => {
  const docs = ["a good film", "a good film with a good cast", "not a good film", "a bad film"].map(words);
  const dense = (r: { idx: Int32Array; val: Float64Array }, n: number) => {
    const v = new Array<number>(n).fill(0);
    r.idx.forEach((j, k) => (v[j] = r.val[k]));
    return v;
  };
  it("the four-sentence matrix", () => {
    const f = bowFeatures(docs);
    const c = bowCounts(docs, f);
    const t = bowTfidf(c, bowIdf(c, f.terms.length));
    assert.deepEqual(f.terms, ["a", "bad", "cast", "film", "good", "not", "with"]);
    assert.equal(cosine(dense(c[0], 7), dense(c[2], 7)).toFixed(2), "0.87");
    assert.equal(cosine(dense(t[0], 7), dense(t[2], 7)).toFixed(2), "0.70");
    assert.deepEqual(dense(t[2], 7).map((v) => v.toFixed(2)), ["0.37", "0.00", "0.00", "0.37", "0.46", "0.72", "0.00"]);
  });
  it("features, strongest weights and the word-order pair", () => {
    assert.equal(tfidfModel.features.terms.length, 17119);
    const top = topTerms(tfidfModel.model, tfidfModel.features.terms, 5);
    assert.deepEqual(top.positive.map(([w]) => w), ["and", "performances", "enjoyable", "funny", "still"]);
    assert.deepEqual(top.negative.map(([w]) => w), ["too", "bad", "dull", "script", "worst"]);
    const pair = ["the film is not good , it is bad", "the film is not bad , it is good"];
    const uni = tfidfModel.scores(pair);
    assert.equal(uni[0], uni[1]);
    assert.equal(uni[0].toFixed(3), "-0.713");
    const bi = fitTextClassifier(trainText, yTrain, { tokenize: words, ngramRange: [1, 2], minDf: 2 });
    assert.equal(bi.features.terms.length, 24856);
    assert.deepEqual(bi.scores(pair).map((z) => z.toFixed(3)), ["-0.412", "-0.517"]);
  });
  it("without the L2 penalty the model overfits; the standard error", () => {
    const m = fitTextClassifier(trainText, yTrain, { tokenize: words, l2: 0 });
    assert.equal(correct(predictions(m.scores(testText)), yTest), 1550);
    assert.equal(correct(predictions(m.scores(trainText)), yTrain), 8530);
    assert.equal((Math.sqrt((0.76 * 0.24) / 2132) * 100).toFixed(1), "0.9");
  });
});

describe("lesson numbers: embeddings", () => {
  const near = (w: string, k: number) => neighbours(vectors, w, k)!.map((n) => `${n.word} ${n.similarity.toFixed(2)}`);
  it("the vectors", () => {
    const f = json("../public/datasets/word-vectors.json");
    assert.deepEqual([vectors.words.length, vectors.dim, f.tokens], [10000, 50, 2760682]);
    const lengths = vectors.words.map((_, i) => Math.hypot(...row(vectors, i))).sort((x, y) => x - y);
    assert.equal(lengths[5000].toFixed(1), "2.6");
  });
  it("neighbours and similarities", () => {
    assert.deepEqual(near("film", 5), ["movie 0.93", "documentary 0.84", "remake 0.84", "hollywood 0.84", "comedy 0.83"]);
    assert.deepEqual(near("good", 5), ["natured 0.80", "bad 0.74", "herein 0.72", "humoured 0.71", "hearty 0.70"]);
    assert.deepEqual(near("boring", 5), ["frustrating 0.87", "unfunny 0.87", "predictable 0.86", "formulaic 0.85", "oddly 0.85"]);
    assert.deepEqual(near("monday", 5), ["tuesday 0.86", "afore 0.81", "fortnight 0.80", "morrow 0.78", "week 0.77"]);
    assert.deepEqual(neighbours(vectors, "king", 3)!.map((n) => n.word), ["babylon", "balak", "nebuchadnezzar"]);
  });
  it("analogies", () => {
    const rank = (a: string, b: string, c: string, want: string) => analogy(vectors, a, b, c, 20)!.findIndex((n) => n.word === want);
    assert.deepEqual(
      [rank("good", "better", "bad", "worse"), rank("he", "his", "she", "her"), rank("two", "three", "four", "five"), rank("france", "paris", "england", "london"), rank("man", "king", "woman", "queen")],
      [0, 0, 2, 6, -1],
    );
    assert.deepEqual(analogy(vectors, "man", "king", "woman", 3)!.map((n) => n.word), ["solomon", "david", "leah"]);
    assert.deepEqual(analogy(vectors, "two", "three", "four", 2)!.map((n) => n.word), ["six", "fifty"]);
    assert.deepEqual(analogy(vectors, "france", "paris", "england", 3)!.map((n) => n.word), ["naples", "lodging", "castle"]);
  });
  it("the he–she direction and averaged sentences", () => {
    const p = (w: string) => projectOnto(vectors, w, "he", "she")!.toFixed(2);
    assert.deepEqual(["maid", "mother", "husband", "nurse", "actor", "professor", "soldier"].map(p), ["0.39", "0.38", "0.38", "0.37", "-0.31", "-0.31", "-0.29"]);
    const a = sentenceVector(vectors, words("the film was good"));
    const b = sentenceVector(vectors, words("the film was not good"));
    assert.equal(cosine(a.vector, b.vector).toFixed(3), "0.974");
    const r = averagedVectorClassifier(vectors, polarity);
    assert.deepEqual([r.ok, r.n, pct1(r.ok / r.n)], [1414, 2132, 66.3]);
  });
});

describe("lesson numbers: sequence models and attention", () => {
  const models = json("../public/datasets/sequence-models.json");
  const w = (k: "rnn" | "lstm") => ({
    input: models[k].input,
    hidden: models[k].hidden,
    wih: Float64Array.from(models[k].wih),
    whh: Float64Array.from(models[k].whh),
    bih: Float64Array.from(models[k].bih),
    bhh: Float64Array.from(models[k].bhh),
  });
  const read = (k: "rnn" | "lstm", s: string) => {
    const xs = words(s)
      .filter((t) => vectors.index.has(t))
      .map((t) => row(vectors, vectors.index.get(t)!));
    return readerProbabilities(w(k), models[k].headW, models[k].headB, k, xs).map((p) => Math.round(p * 100));
  };
  it("the readers word by word", () => {
    assert.deepEqual([read("rnn", "an utterly charming and hilarious film").at(-1), read("lstm", "an utterly charming and hilarious film").at(-1)], [87, 89]);
    assert.deepEqual(read("rnn", "not bad at all"), [51, 27, 32, 19]);
    assert.deepEqual(read("lstm", "not bad at all"), [40, 24, 23, 20]);
    assert.deepEqual(read("lstm", "the acting is good but the plot is a mess"), [41, 45, 34, 62, 71, 71, 26, 19, 15, 12]);
    assert.equal(read("rnn", "the acting is good but the plot is a mess").at(-1), 45);
    assert.deepEqual([read("lstm", "i expected to hate it , but it won me over").at(-1), read("rnn", "i expected to hate it , but it won me over").at(-1)], [60, 22]);
    assert.deepEqual([pct1(models.rnn.testAccuracy), pct1(models.lstm.testAccuracy)], [63, 69.6]);
  });
  it("how far back the gradient reaches", () => {
    const ratio = (k: "rnn" | "lstm", scale: number, fb: number) => {
      const g = gradientReach(k, scale, fb);
      return (g[0] / g[g.length - 1]).toExponential(1);
    };
    assert.equal(ratio("rnn", 1, 0), "6.0e-14");
    assert.equal(ratio("rnn", 3, 0), "8.4e-4");
    assert.deepEqual([0, 1, 2, 3].map((fb) => ratio("lstm", 1, fb)), ["3.6e-9", "6.9e-4", "8.5e-2", "3.4e-1"]);
  });
  it("attention over the default sentence and the worked example", () => {
    const toks = words("the acting is good but the plot is a mess");
    const vecs = toks.map((t) => row(vectors, vectors.index.get(t)!));
    const keys = vecs.filter((_, i) => i !== 3);
    const at = (mult: number) => attend(Float64Array.from(vecs[3], (v) => v * mult), keys, keys, true).weights.map((x) => Math.round(x * 100));
    const w1 = at(1);
    assert.deepEqual([Math.min(...w1), Math.max(...w1)], [10, 13]);
    const w8 = at(8);
    assert.deepEqual([w8[1], w8[8]], [27, 18]);
    assert.ok(nearestTo(vectors, vecs[3], 1).length === 1);
    const a = attend([1, 0, 1, 0], [[1, 0, 1, 0], [0, 1, 0, 1], [1, 1, 0, 0], [0.5, 0, 0.5, 0], [0, 0, 0, 0]], [[0], [1], [2], [3], [4]]);
    assert.deepEqual(a.weights.map((x) => x.toFixed(3)), ["0.339", "0.125", "0.206", "0.206", "0.125"]);
    assert.equal(a.output[0].toFixed(3), "1.652");
  });
});

describe("lesson numbers: evaluation", () => {
  const prob = tfidfModel.scores(testText).map((z) => 1 / (1 + Math.exp(-z)));
  const at = (th: number) => binaryReport(yTest, prob.map((p) => (p >= th ? 1 : 0)));
  it("confusion matrix and thresholds", () => {
    const r = at(0.5);
    assert.deepEqual([r.tp, r.fp, r.fn, r.tn], [819, 264, 247, 802]);
    assert.deepEqual([pct1(r.positive.precision), pct1(r.positive.recall), pct1(r.accuracy)], [75.6, 76.8, 76]);
    const lo = at(0.3);
    const hi = at(0.7);
    assert.deepEqual([pct1(lo.positive.precision), pct1(lo.positive.recall), pct1(lo.accuracy)], [58.4, 95.1, 63.7]);
    assert.deepEqual([pct1(hi.positive.precision), pct1(hi.positive.recall), pct1(hi.accuracy)], [93.8, 39.7, 68.5]);
  });
  it("rare positives, as the lab builds them", () => {
    let seen = 0;
    const nPos = yTest.filter(Boolean).length;
    const keep = yTest.map((y) => (y ? seen++ < Math.round(nPos / 9) : true));
    const y = yTest.filter((_, i) => keep[i]);
    const r = binaryReport(y, prob.filter((_, i) => keep[i]).map((p) => (p >= 0.5 ? 1 : 0)));
    assert.deepEqual([y.length, y.filter(Boolean).length, r.tp, r.tp + r.fp], [1184, 118, 98, 362]);
    assert.deepEqual([pct1(r.accuracy), pct1(y.filter((v) => !v).length / y.length), pct1(r.positive.precision), pct1(r.positive.recall)], [76, 90, 27.1, 83.1]);
  });
  it("slices", () => {
    const pred = prob.map((p) => (p >= 0.5 ? 1 : 0));
    const slice = (f: (s: string) => boolean) => {
      const ix = testText.map((s, i) => (f(s) ? i : -1)).filter((i) => i >= 0);
      return [ix.length, pct1(ix.filter((i) => pred[i] === yTest[i]).length / ix.length)];
    };
    assert.deepEqual(slice((s) => words(s).some(isNegation)), [559, 71]);
    assert.deepEqual(slice((s) => !words(s).some(isNegation)), [1573, 77.8]);
    assert.deepEqual(slice((s) => words(s).length <= 10), [381, 77.2]);
    assert.deepEqual(slice((s) => words(s).length > 10 && words(s).length <= 25), [1246, 76.5]);
    assert.deepEqual(slice((s) => words(s).length > 25), [505, 74.1]);
  });
  it("BLEU and ROUGE of the six candidates", () => {
    const got = CANDIDATES.map(([c]) => [
      sentenceBleu(c, [REFERENCE]).score.toFixed(1),
      (rougeN(REFERENCE, c, 1).fmeasure * 100).toFixed(1),
      (rougeL(REFERENCE, c).fmeasure * 100).toFixed(1),
    ]);
    assert.deepEqual(got, [
      ["100.0", "100.0", "100.0"],
      ["7.2", "46.2", "38.5"],
      ["41.4", "96.3", "74.1"],
      ["26.8", "60.0", "60.0"],
      ["57.7", "85.7", "85.7"],
      ["2.1", "0.0", "0.0"],
    ]);
  });
});
