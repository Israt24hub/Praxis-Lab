"""
Reference values for the Path E (Natural Language Processing) labs, from the libraries the
lessons name. Run after make_text_data.py:
    python tests/fixtures/make_text_fixtures.py
Writes tests/fixtures/text-reference.json and public/datasets/wordpiece-vocab.json.

  preprocessing  scikit-learn's stop words, NLTK's Porter stemmer (Martin's extensions) on every
                 word of the polarity data, unicodedata NFKC / NFD on sample strings
  bpe            subword-nmt's learned merges and segmentations on the polarity training words
  wordpiece      a WordPiece vocabulary trained with Hugging Face tokenizers, and its segmentations
"""
import io
import json
import pathlib
import re
import unicodedata

from nltk.stem.porter import PorterStemmer
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS
from subword_nmt.apply_bpe import BPE
from subword_nmt.learn_bpe import learn_bpe
from tokenizers import Tokenizer, models, pre_tokenizers, trainers

ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA = ROOT / "public" / "datasets"
out = {}
WORD = re.compile(r"[^\W_]+(?:['’][^\W_]+)*")  # the same as text.ts's words(): letters and digits, inner apostrophes

polarity = json.loads((DATA / "sentence-polarity.json").read_text())
sentences, split = polarity["sentences"], polarity["split"]
train = [s for s, t in zip(sentences, split) if t == "t"]
test = [s for s, t in zip(sentences, split) if t == "v"]

# ---------- Preprocessing ----------
vocab = sorted({w for s in sentences for w in WORD.findall(s)})
porter = PorterStemmer(mode=PorterStemmer.MARTIN_EXTENSIONS)
samples = ["ﬁnancial ﬂair", "Ｆｕｌｌ－ｗｉｄｔｈ ＡＢＣ １２３", "café", "cafe\u0301", "naïve résumé", "x² ½ ™", "“smart” ‘quotes’ — dash…", "Ⅻ ㎏ ﬀ"]
out["preprocessing"] = {
    "stopWords": sorted(ENGLISH_STOP_WORDS),
    "words": [w for s in sentences[:200] for w in WORD.findall(s)],
    "sentences200": sentences[:200],
    "porter": {w: porter.stem(w) for w in vocab},
    "nfkc": {s: unicodedata.normalize("NFKC", s) for s in samples},
    "stripAccents": {s: "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn") for s in samples},
    "c1Count": sum(1 for s in sentences if re.search("[\u0080-\u009f]", s)),
    "c1Fixed": {s: s.encode("latin-1").decode("cp1252") for s in sentences if re.search("[\u0080-\u009f]", s)},
}

# ---------- BPE (subword-nmt) ----------
counts = {}
for s in train:
    for w in s.split(" "):
        if w:
            counts[w] = counts.get(w, 0) + 1
codes = io.StringIO()
learn_bpe(io.StringIO("".join(f"{w} {c}\n" for w, c in counts.items())), codes, 3000, min_frequency=2, is_dict=True)
merges = [tuple(line.split(" ")) for line in codes.getvalue().splitlines() if line and not line.startswith("#version")]
codes.seek(0)
bpe = BPE(codes)
test_words = sorted({w for s in test for w in s.split(" ") if w})
out["bpe"] = {
    "merges": [list(m) for m in merges],
    "segment": {w: " ".join(bpe.segment_tokens([w])).split("@@ ") for w in test_words[:3000]},
    "trainTokens": sum(counts.values()),
    "trainTypes": len(counts),
}
codes.seek(0)
bpe500 = BPE(codes, merges=500)
out["bpe"]["segment500"] = {w: " ".join(bpe500.segment_tokens([w])).split("@@ ") for w in test_words[:1000]}

# ---------- WordPiece (Hugging Face tokenizers) ----------
tok = Tokenizer(models.WordPiece(unk_token="[UNK]"))
tok.pre_tokenizer = pre_tokenizers.WhitespaceSplit()
tok.train_from_iterator(train, trainers.WordPieceTrainer(vocab_size=4000, special_tokens=["[UNK]"], show_progress=False))
wp_vocab = sorted(tok.get_vocab(), key=lambda t: tok.get_vocab()[t])
(DATA / "wordpiece-vocab.json").write_text(
    json.dumps(
        {
            "source": "A WordPiece vocabulary of 4,000 pieces trained for this site with Hugging Face tokenizers (WordPieceTrainer) on the Sentence Polarity training sentences",
            "vocab": wp_vocab,
        },
        separators=(",", ":"),
    )
)
out["wordpiece"] = {"segment": {w: tok.encode(w).tokens for w in test_words[:3000]}}

# ---------- Bag of words, TF-IDF and logistic regression ----------
import numpy as np
import torch
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer

torch.set_default_dtype(torch.float64)
labels = [int(c) for c in polarity["labels"]]
ytrain = [l for l, t in zip(labels, split) if t == "t"]
split_ws = lambda s: [w for w in s.split(" ") if w]
bow = {}
for name, kw in {"uni": dict(ngram_range=(1, 1), min_df=1), "bi2": dict(ngram_range=(1, 2), min_df=2)}.items():
    tv = TfidfVectorizer(tokenizer=split_ws, token_pattern=None, lowercase=False, **kw)
    Xt = tv.fit_transform(train).tocsr()
    terms = tv.get_feature_names_out().tolist()
    rows = [{"idx": Xt.indices[Xt.indptr[i]:Xt.indptr[i + 1]].tolist(), "val": Xt.data[Xt.indptr[i]:Xt.indptr[i + 1]].tolist()} for i in range(0, Xt.shape[0], 97)]
    bow[name] = {"nTerms": len(terms), "termsSample": terms[::50], "idfSample": tv.idf_[::50].tolist(), "rows": rows, "rowEvery": 97}
cv = CountVectorizer(tokenizer=split_ws, token_pattern=None, lowercase=False, binary=True)
Xb = cv.fit_transform(train[:300]).tocsr()
bow["binary300"] = {"nTerms": Xb.shape[1], "nnz": int(Xb.nnz), "row7": sorted(Xb[7].indices.tolist())}
# Training trajectory on the first 1,000 training sentences (dense, so PyTorch can do it plainly).
tv = TfidfVectorizer(tokenizer=split_ws, token_pattern=None, lowercase=False)
X = torch.tensor(tv.fit_transform(train[:1000]).toarray())
y = torch.tensor(ytrain[:1000], dtype=torch.float64)
w = torch.zeros(X.shape[1], requires_grad=True)
b = torch.zeros((), requires_grad=True)
opt = torch.optim.Adam([w, b], lr=0.1)
for _ in range(50):
    opt.zero_grad()
    loss = torch.nn.functional.binary_cross_entropy_with_logits(X @ w + b, y) + 1e-4 / 2 * (w @ w)
    loss.backward()
    opt.step()
bow["train1000"] = {"steps": 50, "lr": 0.1, "l2": 1e-4, "w": w.detach().tolist(), "b": b.item(), "loss": loss.item()}
out["bow"] = bow

# ---------- Embeddings (gensim) ----------
import base64
from gensim.models import KeyedVectors
from sklearn.decomposition import PCA

vec = json.loads((DATA / "word-vectors.json").read_text())
qv = np.frombuffer(base64.b64decode(vec["data"]), dtype=np.int8).reshape(len(vec["words"]), vec["dim"]).astype(np.float64)
kv = KeyedVectors(vector_size=vec["dim"])
kv.add_vectors(vec["words"], qv * np.array(vec["scale"])[:, None])
probe = ["good", "bad", "king", "queen", "film", "boring", "funny", "war", "peace", "monday", "three", "red", "father", "ship", "money", "president", "doctor", "nurse"]
emb = {
    "neighbours": {w: kv.most_similar(w, topn=10) for w in probe},
    "similarity": {f"{a} {b}": float(kv.similarity(a, b)) for a, b in [("good", "bad"), ("good", "great"), ("film", "movie"), ("king", "queen"), ("cat", "dog"), ("happy", "sad"), ("boring", "dull")]},
    "analogy": {f"{a} {b} {c}": kv.most_similar(positive=[b, c], negative=[a], topn=5) for a, b, c in [("man", "king", "woman"), ("france", "paris", "england"), ("good", "better", "bad"), ("he", "his", "she"), ("two", "three", "four")]},
}
pca_words = ["king", "queen", "prince", "lady", "man", "woman", "boy", "girl", "film", "movie", "story", "music", "good", "great", "bad", "awful"]
P = PCA(n_components=2).fit(kv[pca_words])
emb["pca"] = {"words": pca_words, "points": P.transform(kv[pca_words]).tolist(), "components": P.components_.tolist()}
out["embeddings"] = emb

# ---------- RNN, LSTM and attention (PyTorch autograd) ----------
rs = np.random.default_rng(11)
D, H, T = 5, 8, 12
seq = {"D": D, "H": H, "T": T, "x": rs.normal(size=(T, D)).tolist()}
for kind in ("rnn", "lstm"):
    net = (torch.nn.LSTM if kind == "lstm" else torch.nn.RNN)(D, H)
    params = {n: torch.tensor(rs.uniform(-0.6, 0.6, size=tuple(p.shape))) for n, p in net.named_parameters()}
    with torch.no_grad():
        for n, p in net.named_parameters():
            p.copy_(params[n])
    x = torch.tensor(seq["x"]).unsqueeze(1).requires_grad_(True)
    hs, _ = net(x)
    hs[-1].sum().backward()
    seq[kind] = {"weights": {n: v.flatten().tolist() for n, v in params.items()}, "hs": hs[:, 0].tolist(), "grad": x.grad[:, 0].tolist()}
q = torch.tensor(rs.normal(size=(1, 1, 6)))
K = torch.tensor(rs.normal(size=(1, 7, 6)))
V = torch.tensor(rs.normal(size=(1, 7, 3)))
seq["attention"] = {
    "q": q[0, 0].tolist(),
    "K": K[0].tolist(),
    "V": V[0].tolist(),
    "output": torch.nn.functional.scaled_dot_product_attention(q, K, V)[0, 0].tolist(),
    "weights": torch.softmax(q[0] @ K[0].T / 6**0.5, -1)[0].tolist(),
}
out["sequence"] = seq

# ---------- Metrics (scikit-learn, sacrebleu, rouge-score) ----------
import sacrebleu
from rouge_score import rouge_scorer
from sklearn.metrics import precision_recall_fscore_support
from sacrebleu.tokenizers.tokenizer_13a import Tokenizer13a

truth = rs.integers(0, 2, 300).tolist()
pred = [t if rs.random() < 0.8 else 1 - t for t in truth]
p_, r_, f_, s_ = precision_recall_fscore_support(truth, pred, labels=[0, 1])
reference = "The new library opens on Monday and stays open until nine in the evening."
candidates = [
    "The new library opens on Monday and stays open until nine in the evening.",
    "From Monday, the new library is open each day until 9 pm.",
    "Monday the library opens new and stays open until nine in evening the.",
    "The new library opens on Monday.",
    "The new library closes on Monday and stays closed until nine in the evening.",
    "Opening hours are not known yet.",
]
scorer = rouge_scorer.RougeScorer(["rouge1", "rouge2", "rougeL"])
out["metrics"] = {
    "truth": truth,
    "pred": pred,
    "precision": p_.tolist(),
    "recall": r_.tolist(),
    "f1": f_.tolist(),
    "support": s_.tolist(),
    "reference": reference,
    "candidates": candidates,
    "tokens13a": [Tokenizer13a()(c).split() for c in candidates + ["Prices: $4.50, 1,000 items - e.g. (big) [x] & 3-4 'quotes'?"]],
    "sentenceBleu": [sacrebleu.sentence_bleu(c, [reference]).score for c in candidates],
    "corpusBleu": sacrebleu.corpus_bleu(candidates, [[reference] * len(candidates)]).score,
    "rouge": [{k: [v.precision, v.recall, v.fmeasure] for k, v in scorer.score(reference, c).items()} for c in candidates],
}

path = ROOT / "tests" / "fixtures" / "text-reference.json"
path.write_text(json.dumps(out, ensure_ascii=False))
print("wrote", path, path.stat().st_size, "bytes")
print("merges", len(merges), merges[:8])
print("c1 sentences", out["preprocessing"]["c1Count"])
