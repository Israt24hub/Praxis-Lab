/*
 * The text files the Natural Language Processing labs fetch from /public/datasets (kept out of the
 * page bundles), each fetched and parsed once per page and shared between labs. Licences and
 * provenance are recorded in DECISIONS.md; the files are made by tests/fixtures/make_text_data.py,
 * make_text_fixtures.py and make_sequence_models.py.
 */
import { type BpeModel, countWords, learnBpe } from "./bpe.ts";
import { parseVectors, type VectorsFile, type WordVectors } from "./embeddings.ts";
import { polaritySplit, type PolarityData } from "./text-classifier.ts";

export interface ProductReviews extends PolarityData {
  products: string[];
  /** Index into products for each sentence, one character per sentence. */
  product: string;
}

export interface ReaderWeights {
  input: number;
  hidden: number;
  wih: number[];
  whh: number[];
  bih: number[];
  bhh: number[];
  headW: number[];
  headB: number;
  testAccuracy: number;
}

export interface SequenceModels {
  rnn: ReaderWeights;
  lstm: ReaderWeights;
}

export const CREDITS = {
  polarity: "Sentence Polarity v1.0 (Bo Pang & Lillian Lee, 2005), CC BY 4.0",
  products: "Customer review sentences (Minqing Hu & Bing Liu, 2004), CC BY 4.0",
  vectors:
    "Word vectors trained here with gensim's word2vec on public-domain books and speeches from NLTK (Project Gutenberg selection, US inaugural and State of the Union addresses) plus the training sentences",
  wordpiece: "WordPiece vocabulary of 4,000 pieces, trained here on the training sentences with Hugging Face tokenizers",
  readers: "RNN and LSTM readers trained here in PyTorch over the word vectors above",
} as const;

const cache = new Map<string, Promise<unknown>>();

function load<T>(name: string, url: string, parse: (raw: never) => T = (x) => x as T): Promise<T> {
  let p = cache.get(name) as Promise<T> | undefined;
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`Could not load ${url.split("/").pop()} (${r.status})`);
        return r.json();
      })
      .then((raw) => parse(raw as never))
      .catch((e: unknown) => {
        cache.delete(name);
        throw e;
      });
    cache.set(name, p);
  }
  return p;
}

export const loadPolarity = () => load<PolarityData>("polarity", "/datasets/sentence-polarity.json");
export const loadProducts = () => load<ProductReviews>("products", "/datasets/product-reviews.json");
export const loadVectors = () => load<WordVectors>("vectors", "/datasets/word-vectors.json", (f: VectorsFile) => parseVectors(f));
export const loadWordPiece = () =>
  load<ReadonlySet<string>>("wordpiece", "/datasets/wordpiece-vocab.json", (f: { vocab: string[] }) => new Set(f.vocab));
export const loadReaders = () => load<SequenceModels>("readers", "/datasets/sequence-models.json");

let learned: Promise<BpeModel> | null = null;
/** 3,000 BPE merges learned from the training sentences, once per page (about a second). */
export function learnPolarityBpe(d: PolarityData) {
  learned ??= new Promise((resolve) =>
    setTimeout(() => {
      const { train } = polaritySplit(d);
      resolve(learnBpe(countWords(train.map((i) => d.sentences[i])), 3000));
    }, 30),
  );
  return learned;
}
