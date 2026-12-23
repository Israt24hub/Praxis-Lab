"""
Trains the two small sentiment readers of the "Sequence models and attention" lab in PyTorch and
writes their weights as TypeScript. Run after make_text_data.py:
    python tests/fixtures/make_sequence_models.py

Both read a sentence word by word over the shipped word vectors (public/datasets/word-vectors.json,
kept frozen), then classify it from the last hidden state with one linear layer: a vanilla tanh
RNN and an LSTM, 32 hidden units each, the same seed, data and optimiser. Words outside the
10,000-word vocabulary are skipped. Weights are rounded to 1e-6 and the test logits are computed
again from the rounded weights, so the browser can be checked against them exactly.

Writes public/datasets/sequence-models.json and tests/fixtures/sequence-reference.json.
"""
import base64
import json
import pathlib
import re

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

ROOT = pathlib.Path(__file__).resolve().parents[2]
torch.set_default_dtype(torch.float64)
WORD = re.compile(r"[^\W_]+(?:['’][^\W_]+)*")  # text.ts words()

vec = json.loads((ROOT / "public" / "datasets" / "word-vectors.json").read_text())
q = np.frombuffer(base64.b64decode(vec["data"]), dtype=np.int8).reshape(len(vec["words"]), vec["dim"]).astype(np.float64)
E = torch.tensor(q * np.array(vec["scale"])[:, None])
index = {w: i for i, w in enumerate(vec["words"])}

pol = json.loads((ROOT / "public" / "datasets" / "sentence-polarity.json").read_text())
ids = [[index[w] for w in WORD.findall(s) if w in index] for s in pol["sentences"]]
labels = [int(c) for c in pol["labels"]]
tr = [i for i, t in enumerate(pol["split"]) if t == "t" and ids[i]]
te = [i for i, t in enumerate(pol["split"]) if t == "v"]


class Reader(nn.Module):
    def __init__(self, kind):
        super().__init__()
        self.rnn = (nn.LSTM if kind == "lstm" else nn.RNN)(vec["dim"], 32, batch_first=True)
        self.head = nn.Linear(32, 1)

    def forward(self, batch):
        lengths = torch.tensor([len(s) for s in batch])
        x = nn.utils.rnn.pad_sequence([E[torch.tensor(s)] for s in batch], batch_first=True)
        packed = nn.utils.rnn.pack_padded_sequence(x, lengths, batch_first=True, enforce_sorted=False)
        _, h = self.rnn(packed)
        h = h[0] if isinstance(h, tuple) else h
        return self.head(h[-1]).squeeze(-1)


def logits(model, rows):
    out = []
    with torch.no_grad():
        for i in rows:
            if ids[i]:
                out.append(model([ids[i]]).item())
            else:
                out.append(model.head.bias.item())  # nothing to read: the bias alone
    return out


models, ref = {}, {}
for kind in ("rnn", "lstm"):
    torch.manual_seed(7)
    m = Reader(kind)
    opt = torch.optim.Adam(m.parameters(), lr=0.005)
    rng = np.random.default_rng(7)
    for epoch in range(8):
        order = rng.permutation(tr)
        for k in range(0, len(order), 64):
            rows = order[k : k + 64]
            opt.zero_grad()
            loss = F.binary_cross_entropy_with_logits(m([ids[i] for i in rows]), torch.tensor([float(labels[i]) for i in rows]))
            loss.backward()
            opt.step()
    with torch.no_grad():
        for p in m.parameters():
            p.copy_(torch.round(p * 1e6) / 1e6)
    test_logits = logits(m, te)
    acc = float(np.mean([(z > 0) == (labels[i] == 1) for z, i in zip(test_logits, te)]))
    models[kind] = m
    ref[kind] = {"testLogits": test_logits, "testAccuracy": acc}
    # One sentence step by step: the hidden state after every word, for checking the browser's loop.
    s = ids[te[0]]
    with torch.no_grad():
        x = E[torch.tensor(s)].unsqueeze(0)
        seq, _ = m.rnn(x)
    ref[kind]["steps0"] = seq[0].tolist()
    print(kind, "test accuracy", round(acc, 4))

r6 = lambda t: [round(v, 6) for v in t.detach().flatten().tolist()]
file = {
    "source": "Two sentiment readers trained for this site in PyTorch (tests/fixtures/make_sequence_models.py) on the Sentence Polarity training sentences",
    "note": "A tanh RNN and an LSTM with 32 hidden units over the frozen word vectors of word-vectors.json, each with a linear head on the last hidden state (a positive logit means positive). Layout as torch.nn.RNN and torch.nn.LSTM store it; the LSTM's gates are input, forget, cell, output.",
}
for kind, m in models.items():
    r = m.rnn
    file[kind] = {
        "input": 50,
        "hidden": 32,
        "wih": r6(r.weight_ih_l0),
        "whh": r6(r.weight_hh_l0),
        "bih": r6(r.bias_ih_l0),
        "bhh": r6(r.bias_hh_l0),
        "headW": r6(m.head.weight),
        "headB": round(m.head.bias.item(), 6),
        "testAccuracy": round(ref[kind]["testAccuracy"], 6),
    }
(ROOT / "public" / "datasets" / "sequence-models.json").write_text(json.dumps(file, separators=(",", ":")))
(ROOT / "tests" / "fixtures" / "sequence-reference.json").write_text(json.dumps(ref))
print("written")
