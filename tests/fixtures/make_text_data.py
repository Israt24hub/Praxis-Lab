"""
Builds the text datasets the Path E (Natural Language Processing) labs load from public/datasets.

Run with numpy and gensim installed, and PYTHONHASHSEED=0 so gensim's word2vec is reproducible:
    PYTHONHASHSEED=0 python tests/fixtures/make_text_data.py <nltk_data folder>
The folder must hold NLTK's corpora sentence_polarity, product_reviews_1, gutenberg, inaugural and
state_union (from https://github.com/nltk/nltk_data). Writes:

  public/datasets/sentence-polarity.json  Pang & Lee's 10,662 movie-review snippets (CC BY 4.0),
                                          with a fixed stratified 80/20 train/test split
  public/datasets/product-reviews.json    Hu & Liu's annotated product-review sentences (CC BY 4.0),
                                          labelled positive or negative from their opinion marks
  public/datasets/word-vectors.json       50-dimensional word2vec vectors for the 10,000 most frequent
                                          words, trained here on public-domain books and speeches plus
                                          the polarity *training* sentences, stored as 8-bit integers
"""
import base64
import glob
import json
import os
import pathlib
import re
import sys
from collections import Counter

import numpy as np
from gensim.models import Word2Vec

ROOT = pathlib.Path(__file__).resolve().parents[2]
NLTK = pathlib.Path(sys.argv[1])
OUT = ROOT / "public" / "datasets"
OUT.mkdir(parents=True, exist_ok=True)
assert os.environ.get("PYTHONHASHSEED") == "0", "run with PYTHONHASHSEED=0"
WORD = re.compile(r"[a-z]+(?:'[a-z]+)?")

# ---------- Sentence polarity ----------
sp = NLTK / "sentence_polarity"
pos = (sp / "rt-polarity.pos").read_text(encoding="utf-8").splitlines()
neg = (sp / "rt-polarity.neg").read_text(encoding="utf-8").splitlines()
assert len(pos) == len(neg) == 5331
sentences = [s.strip() for s in pos + neg]
labels = [1] * len(pos) + [0] * len(neg)
rng = np.random.default_rng(2026)
split = np.array(["t"] * len(sentences))
for c in (0, 1):
    idx = np.where(np.array(labels) == c)[0]
    test = rng.choice(idx, size=round(0.2 * len(idx)), replace=False)
    split[test] = "v"
polarity = {
    "source": "Sentence Polarity Dataset v1.0 (movie-review snippets from Rotten Tomatoes), as distributed with NLTK",
    "creators": "Bo Pang and Lillian Lee",
    "citation": "B. Pang and L. Lee, “Seeing stars: Exploiting class relationships for sentiment categorization with respect to rating scales”, ACL 2005",
    "licence": "CC BY 4.0",
    "url": "https://www.cs.cornell.edu/people/pabo/movie-review-data/",
    "note": "Snippets are lower-cased and tokenised (words and punctuation separated by spaces) as in the original release. Split: stratified 80/20, numpy seed 2026.",
    "sentences": sentences,
    "labels": "".join(map(str, labels)),
    "split": "".join(split),
}
(OUT / "sentence-polarity.json").write_text(json.dumps(polarity, ensure_ascii=False, separators=(",", ":")))
train_sentences = [s for s, t in zip(sentences, split) if t == "t"]
print("polarity", len(sentences), "train", len(train_sentences), "test", int((split == "v").sum()))

# ---------- Product reviews ----------
products, rows = [], []
for f in sorted((NLTK / "product_reviews_1").glob("*.txt")):
    if f.name == "README.txt":
        continue
    products.append(f.stem.replace("_", " "))
    for line in f.read_text(encoding="utf-8", errors="replace").splitlines():
        if "##" not in line:
            continue
        marks, text = line.split("##", 1)
        signs = {m[0] for m in re.findall(r"\[([+-])\d\]", marks)}
        text = text.strip()
        if len(signs) == 1 and text:
            rows.append((text, 1 if "+" in signs else 0, len(products) - 1))
reviews = {
    "source": "Customer Review Datasets (5 products), as distributed with NLTK",
    "creators": "Minqing Hu and Bing Liu",
    "citation": "M. Hu and B. Liu, “Mining and summarizing customer reviews”, KDD 2004",
    "licence": "CC BY 4.0",
    "url": "https://www.cs.uic.edu/~liub/FBS/sentiment-analysis.html",
    "note": "A sentence is positive if all its opinion marks are [+n], negative if all are [-n]; sentences with no marks or mixed marks are left out.",
    "products": products,
    "sentences": [r[0] for r in rows],
    "labels": "".join(str(r[1]) for r in rows),
    "product": "".join(str(r[2]) for r in rows),
}
(OUT / "product-reviews.json").write_text(json.dumps(reviews, ensure_ascii=False, separators=(",", ":")))
print("reviews", len(rows), "positive", sum(r[1] for r in rows))

# ---------- Word vectors ----------
corpus = []
books = sorted(glob.glob(str(NLTK / "gutenberg" / "*.txt"))) + sorted(glob.glob(str(NLTK / "inaugural" / "*.txt"))) + sorted(glob.glob(str(NLTK / "state_union" / "*.txt")))
for f in books:
    text = pathlib.Path(f).read_text(encoding="latin-1").lower()
    for s in re.split(r"[.!?;]\s+", text):
        toks = WORD.findall(s)
        if len(toks) > 2:
            corpus.append(toks)
for s in train_sentences:
    toks = WORD.findall(s)
    if len(toks) > 2:
        corpus.append(toks)
counts = Counter(t for s in corpus for t in s)
print("corpus sentences", len(corpus), "tokens", sum(counts.values()))
model = Word2Vec(corpus, vector_size=50, window=5, min_count=5, sg=1, negative=5, epochs=10, workers=1, seed=1)
words = [w for w, _ in counts.most_common() if w in model.wv][:10000]
vecs = np.stack([model.wv[w] for w in words]).astype(np.float64)
scale = np.abs(vecs).max(axis=1) / 127.0
q = np.round(vecs / scale[:, None]).astype(np.int8)
vectors = {
    "source": "word2vec (skip-gram, gensim) trained for this site",
    "corpus": f"{len(books)} public-domain texts from NLTK (Project Gutenberg selections, US inaugural and State of the Union addresses) plus the training sentences of the Sentence Polarity Dataset",
    "tokens": int(sum(counts.values())),
    "settings": "50 dimensions, window 5, minimum count 5, 5 negative samples, 10 epochs, seed 1",
    "note": "The 10,000 most frequent words. Each vector is stored as 50 signed bytes times its own scale.",
    "dim": 50,
    "words": words,
    "counts": [int(counts[w]) for w in words],
    "scale": [float(f"{s:.9g}") for s in scale],
    "data": base64.b64encode(q.tobytes()).decode(),
}
(OUT / "word-vectors.json").write_text(json.dumps(vectors, separators=(",", ":")))
print("vectors", len(words), "file bytes", (OUT / "word-vectors.json").stat().st_size)
