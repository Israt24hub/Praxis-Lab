import type { Lesson } from "../../types/content";

/*
 * Vocabulary and token IDs. Lab numbers come from Sentence Polarity through src/lib/vocab.ts
 * (vocabulary, encoding, padding, coverage); every quoted number is asserted in tests/nlp.test.ts.
 * The code output was produced by running the script with PyTorch.
 */
export const vocabularyTokenIds: Lesson = {
  id: "vocabulary-token-ids",
  pathSlug: "nlp-language-models",
  topicSlug: "vocabulary-token-ids",
  title: "Vocabulary and token IDs",
  summary:
    "A network cannot read strings, only integers. A vocabulary maps each known token to an ID, reserves IDs for padding, unknown words and sequence boundaries, and must be built from training text alone. Batches of different lengths are then padded to one length, with a mask saying which positions are real.",
  level: "intermediate",
  minutes: [40, 60],
  objectives: [
    "Build a **vocabulary** from training text with special tokens and a frequency cut-off",
    "Encode and decode sentences, and measure how often new text hits **[UNK]**",
    "Explain why building the vocabulary on test data is **leakage**",
    "Pad and truncate a batch and construct its **attention mask**",
  ],
  prerequisites: [
    { label: "Tokenization", href: "/learn/nlp-language-models/tokenization" },
    { label: "Vectors, matrices and tensors", href: "/learn/math-foundations/vectors-matrices-tensors" },
  ],

  intro: [
    {
      type: "p",
      text: "After tokenization, each token is replaced by an integer: its position in the **vocabulary**. Those integers index rows of an embedding table (next lessons), so the vocabulary fixes what a model can tell apart. Everything outside it collapses into one **unknown** token.",
    },
    {
      type: "p",
      text: "Models also process sentences in **batches** — one tensor holding many sentences — and a tensor must be rectangular. Short sentences are **padded** with a dummy ID, long ones **truncated**, and a **mask** records which positions hold real tokens.",
    },
  ],

  why: [
    {
      type: "p",
      text: "A word vocabulary built from the 8,530 training sentences, keeping every word seen at least twice, has 8,909 entries (including 4 special tokens). On the 2,132 test sentences, 8.71% of words are unknown to it, and 71.2% of sentences contain at least one [UNK]. Keeping every word seen once raises the vocabulary to 17,123 and still leaves 5.20% of test words unknown: new text always brings new words.",
    },
    {
      type: "p",
      text: "Mistakes here are silent. Build the vocabulary from training and test text together and the unknown rate on the test set drops to 0% — a leak that makes evaluation look better than real use. Forget the mask and a model averages or attends over padding as if it were text.",
    },
  ],

  explanation: {
    beginner: [
      {
        type: "p",
        text: "**A vocabulary is a numbered list.** Position 0 might be [PAD], 1 [UNK], 2 [BOS] (beginning of sequence), 3 [EOS] (end), then the words, most frequent first. Encoding replaces each word by its number; decoding goes back.",
      },
      {
        type: "p",
        text: "**Unknown words.** A word not in the list gets the [UNK] number. To keep the list manageable you usually drop rare words (say, those seen only once), which turns them into [UNK] too. Subword tokenizers avoid most unknowns by spelling rare words from pieces.",
      },
      {
        type: "p",
        text: "**Training text only.** The vocabulary is part of the model, so it must come from the training data. Test sentences stand in for text the model has never seen; letting them shape the vocabulary is cheating.",
      },
      {
        type: "p",
        text: "**Padding and masks.** To stack sentences of 6, 12 and 15 tokens into one table, pad the short ones with [PAD] up to the longest (or cut everything to a maximum length). A second table of 1s and 0s — the **attention mask** — marks real tokens with 1 and padding with 0.",
      },
    ],
    technical: [
      {
        type: "p",
        text: "**Construction.** `itos` (index → string) lists the specials then tokens with count ≥ `min_freq`, sorted by count with a deterministic tie-break, optionally capped at `max_size`; `stoi` inverts it with a default of [UNK]. Sorting by frequency is convention; what matters is that IDs are fixed once the model is trained.",
      },
      {
        type: "p",
        text: "**Coverage.** Report the out-of-vocabulary (OOV) rate on held-out text at the token level and the share of sequences with any OOV. Word frequencies are heavy-tailed: in the lab, raising `min_freq` from 1 to 5 shrinks the vocabulary from 17,123 to 3,864 while unknown test tokens rise from 5.20% to 15.53%.",
      },
      {
        type: "p",
        text: "**Batching.** With right padding, sequence i is `ids[i, :len_i]` followed by PAD; with left padding the real tokens are right-aligned (common for decoder-only generation, so the last position is always real). Truncation keeps the first or the last `max_length` tokens. The mask `m[i, t] = 1[t is a real token]` is used to exclude padding: as −∞ added to attention scores, as weights in a mean, or via packed sequences in RNNs. Special tokens such as [BOS]/[EOS] (or [CLS]/[SEP] in BERT) are added before padding.",
      },
      {
        type: "p",
        text: "**Leakage.** Any statistic fitted on data — vocabulary, IDF weights, normalisation constants — must be fitted on the training split only and then applied unchanged to validation and test data.",
      },
    ],
  },

  analogy: {
    title: "A cloakroom with numbered hooks",
    blocks: [
      {
        type: "p",
        text: "Regular visitors get their own hook number; everyone else’s coat goes on one shared hook marked “other”. When a coach party arrives, coats are hung in rows of equal length, with empty hooks at the end of short rows, and a list says which hooks are actually in use.",
      },
      {
        type: "p",
        text: "Where the analogy fails: the cloakroom attendant can still tell the “other” coats apart. A model cannot: every [UNK] looks identical to it.",
      },
    ],
  },

  workedExample: {
    title: "Encoding and padding three sentences",
    blocks: [
      { type: "p", text: "Vocabulary from the training sentences, words seen at least twice (8,909 entries). The lab’s default sentence:" },
      { type: "p", text: "`The cinematographer's work is breathtaking, but the script is dreadful.`" },
      {
        type: "table",
        caption: "Lowercased words and their IDs, with [BOS] and [EOS]",
        head: ["Token", "[BOS]", "the", "cinematographer's", "work", "is", "breathtaking", "but", "the", "script", "is", "dreadful", "[EOS]"],
        rows: [["ID", "2", "4", "**1** ([UNK])", "79", "9", "2496", "14", "4", "150", "9", "2920", "3"]],
      },
      {
        type: "p",
        text: "“the” has ID 4: the most frequent word comes straight after the four specials. “cinematographer's” was seen fewer than twice in training, so it is [UNK]. Our 3,000-merge BPE instead spells the sentence as 19 pieces (`cinem@@ at@@ ograph@@ er's` …) with nothing unknown.",
      },
      {
        type: "p",
        text: "Now batch it with “a gripping , funny film .” (6 IDs with markers) and a 15-ID sentence, maximum length 12, padding after:",
      },
      {
        type: "table",
        caption: "IDs (top) and attention mask (bottom); 0 is [PAD]",
        head: ["Row", "IDs", "Mask"],
        rows: [
          ["1", "2 4 1 79 9 2496 14 4 150 9 2920 3", "1 1 1 1 1 1 1 1 1 1 1 1"],
          ["2", "2 5 900 67 17 3 **0 0 0 0 0 0**", "1 1 1 1 1 1 0 0 0 0 0 0"],
          ["3", "2 4 118 9 531 14 4 205 9 2416 6 4 (cut)", "1 1 1 1 1 1 1 1 1 1 1 1"],
        ],
      },
      { type: "p", text: "The third sentence loses its last three IDs (“music”, “lingers” and [EOS]); truncating from the start instead would keep the ending — which one is right depends on where the important words usually are." },
    ],
  },

  math: {
    blocks: [
      { type: "equation", expression: "V = specials ∪ { w : count_train(w) ≥ k }", meaning: "The vocabulary: special tokens plus training tokens seen at least k times." },
      { type: "equation", expression: "id(w) = stoi[w] if w ∈ V, else id([UNK])", meaning: "Encoding a token." },
      { type: "equation", expression: "OOV rate = |{t in test : t ∉ V}| / |test tokens|", meaning: "Share of held-out tokens the vocabulary cannot represent." },
      { type: "equation", expression: "m[i, t] = 1 if t < len_i else 0   (right padding)", meaning: "The attention mask for a padded batch." },
    ],
    notation: [
      { symbol: "V", meaning: "Vocabulary" },
      { symbol: "k", meaning: "Minimum training frequency (min_freq)" },
      { symbol: "stoi, itos", meaning: "String-to-index and index-to-string tables" },
      { symbol: "len_i", meaning: "Number of real tokens in sequence i" },
    ],
  },

  process: {
    title: "From text to a batch of IDs",
    steps: [
      { title: "Tokenize the training split", text: "With the tokenizer the model will use at inference." },
      { title: "Count and cut", text: "Keep tokens above a frequency threshold or up to a maximum size; add special tokens first." },
      { title: "Freeze the mapping", text: "Save itos/stoi with the model. Never rebuild it on new data." },
      { title: "Check coverage", text: "OOV rate on validation text, and the most common unknown words." },
      { title: "Encode, add markers, truncate", text: "Apply [BOS]/[EOS] or the model’s equivalents, then cut to the maximum length." },
      { title: "Pad and mask", text: "Pad to the longest sequence in the batch and pass the mask to the model." },
    ],
  },

  interactive: {
    component: "vocab-lab",
    kind: "computation",
    intro:
      "Build a word vocabulary from the 8,530 training sentences and measure what it misses on the 2,132 test sentences; encode a sentence of your own; and pad a batch of three sentences, choosing the maximum length, where padding goes and which end is cut.",
    tryThis: [
      "Move “Keep words seen at least this many times” from 1 to 20 and watch the vocabulary size and unknown rates.",
      "Tick “Also count the test sentences” and see what happens to the unknown rate.",
      "Type a sentence with a rare word and compare its word IDs with the BPE pieces below.",
      "Change the maximum length and the padding side; read the IDs and mask together.",
    ],
    expect: [
      { action: "Minimum count 1 → 2 → 5 → 20", result: "Vocabulary 17,123 → 8,909 → 3,864 → 938; unknown test tokens 5.20% → 8.71% → 15.53% → 30.26%." },
      { action: "Count the test sentences too", result: "The unknown rate falls to 0% — a leak, not an improvement." },
      { action: "The default sentence", result: "1 of 10 words unknown (“cinematographer's”); 19 BPE pieces, none unknown." },
      { action: "Maximum length 12", result: "3 sequences of 12; the second has 6 padding positions (mask 0); one sequence is cut." },
    ],
  },

  code: {
    label: "vocab_and_padding.py",
    language: "Python",
    source: `import random
from collections import Counter

import torch
from nltk.corpus import sentence_polarity
from torch.nn.utils.rnn import pad_sequence

sents = list(sentence_polarity.sents())
random.Random(0).shuffle(sents)
cut = int(0.8 * len(sents))
train, test = sents[:cut], sents[cut:]                     # the vocabulary sees only train

counts = Counter(w for s in train for w in s)
specials = ["[PAD]", "[UNK]", "[BOS]", "[EOS]"]
for min_freq in (1, 2, 5):
    itos = specials + sorted((w for w, n in counts.items() if n >= min_freq), key=lambda w: (-counts[w], w))
    stoi = {w: i for i, w in enumerate(itos)}
    test_tokens = [w for s in test for w in s]
    unk = sum(w not in stoi for w in test_tokens)
    print(f"min_freq {min_freq}: vocabulary {len(itos)}, unknown test tokens {unk / len(test_tokens):.2%}")

itos = specials + sorted((w for w, n in counts.items() if n >= 2), key=lambda w: (-counts[w], w))
stoi = {w: i for i, w in enumerate(itos)}
encode = lambda s: torch.tensor([2] + [stoi.get(w, 1) for w in s] + [3])
batch = ["a gripping , funny film .".split(), "the cinematographer's work is breathtaking .".split(), "dreadful .".split()]
ids = pad_sequence([encode(s) for s in batch], batch_first=True, padding_value=0)
mask = (ids != 0).long()
print(ids)
print(mask)
print([itos[i] for i in ids[1].tolist()])`,
    walkthrough: [
      { lines: "8–11", text: "Shuffle the sentences with a fixed seed and split 80/20; only the training part is used to build the vocabulary." },
      { lines: "13–20", text: "Specials first, then words seen at least `min_freq` times, most frequent first; measure unknown test tokens." },
      { lines: "22–24", text: "The vocabulary for min_freq 2, and an encoder that adds [BOS] (2) and [EOS] (3) and maps unknown words to [UNK] (1)." },
      { lines: "25–27", text: "Pad three sentences to one length with ID 0 and build the mask." },
      { lines: "28–30", text: "Print IDs, mask, and one decoded row." },
    ],
    shapes: [
      { name: "itos", shape: "list of ~9,000 strings", meaning: "Index → token for min_freq 2" },
      { name: "ids", shape: "(3, 8)", meaning: "Padded batch: 3 sentences, longest has 8 IDs with markers" },
      { name: "mask", shape: "(3, 8)", meaning: "1 for real tokens, 0 for padding" },
    ],
    output: {
      label: "Output",
      text: `min_freq 1: vocabulary 19004, unknown test tokens 5.74%
min_freq 2: vocabulary 9015, unknown test tokens 8.92%
min_freq 5: vocabulary 3727, unknown test tokens 15.21%
tensor([[   2,    7,  910,    6,   75,   19,    4,    3],
        [   2,    5,    1,   89,   11, 1888,    4,    3],
        [   2, 2801,    4,    3,    0,    0,    0,    0]])
tensor([[1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 1, 1, 0, 0, 0, 0]])
['[BOS]', 'the', '[UNK]', 'work', 'is', 'breathtaking', '.', '[EOS]']`,
      note: "Produced by running the script with PyTorch and NLTK. NLTK’s tokens include punctuation and the split differs from the lab’s, so the sizes differ (9,015 here, 8,909 in the lab at min_freq 2), but the pattern is the same: a smaller vocabulary means many more unknown test tokens.",
    },
  },

  useCases: [
    {
      title: "Training any text model from scratch",
      text: "Vocabulary, encoding and padding are the first code in every text pipeline that does not reuse a pretrained tokenizer.",
    },
    {
      title: "Using pretrained models",
      text: "Hugging Face tokenizers return `input_ids` and `attention_mask` — exactly the IDs and mask built here — and the model expects both.",
    },
    {
      title: "Monitoring data drift",
      text: "A rising OOV rate on incoming text is a cheap early warning that the input no longer looks like the training data.",
    },
  ],

  mistakes: [
    {
      kind: "mistake",
      title: "Building the vocabulary on all the data",
      text: "Test-set words then look known, hiding the unknown-word problem the deployed model will face.",
    },
    {
      kind: "mistake",
      title: "Forgetting the mask",
      text: "Without it, padding is averaged into sentence vectors and attended to like real words; results then depend on batch composition.",
    },
    {
      kind: "mistake",
      title: "Rebuilding the vocabulary later",
      text: "A new vocabulary assigns new IDs; the trained embedding rows no longer match. Version the vocabulary with the weights.",
    },
    {
      kind: "misconception",
      title: "“A bigger vocabulary is always better”",
      text: "Rare entries get too few training examples to learn useful vectors; the frequency cut-off is a real trade-off.",
    },
    {
      kind: "limitation",
      title: "Truncation discards information",
      text: "Cutting at a fixed length loses whatever lies beyond it, which may be the conclusion of a review.",
    },
  ],

  exercise: {
    prompt: [
      { type: "p", text: "Training sentences: “the cat sat”, “the dog sat”, “a cat ran”. Specials: [PAD]=0, [UNK]=1, [BOS]=2, [EOS]=3." },
      {
        type: "list",
        ordered: true,
        items: [
          "Build the vocabulary with min_freq = 2 (ties alphabetical). List it with IDs.",
          "Encode “the bird sat” with [BOS] and [EOS].",
          "Pad [2, 6, 1, 5, 3] and [2, 4, 3] into a batch with right padding, and write the mask.",
          "Someone adds the test sentence “a bird sang” to the vocabulary-building data. What changes, and why is it a problem?",
        ],
      },
    ],
    hints: ["Count each word over the three sentences.", "Unknown words map to 1.", "Pad to the longest.", "Think about what the test set is meant to simulate."],
    solution: [
      { type: "p", text: "Counts: the 2, sat 2, cat 2, dog 1, a 1, ran 1. Kept (≥ 2), ties alphabetical: cat, sat, the. Vocabulary: [PAD] 0, [UNK] 1, [BOS] 2, [EOS] 3, **cat 4, sat 5, the 6**." },
      { type: "p", text: "“the bird sat” → **[2, 6, 1, 5, 3]**." },
      { type: "p", text: "IDs [[2, 6, 1, 5, 3], [2, 4, 3, 0, 0]], mask [[1, 1, 1, 1, 1], [1, 1, 1, 0, 0]]." },
      { type: "p", text: "With “a” now seen twice it enters the vocabulary (and “bird” and “sang” could too with a lower cut-off), so test words look known. The test set no longer simulates unseen text: the OOV rate and the accuracy measured on it are optimistic." },
    ],
  },

  quiz: [
    {
      question: "Why must the vocabulary be built from the training split only?",
      options: [
        "It is faster",
        "Using test text leaks information and makes unknown words look rarer than they will be",
        "Test text has no words",
        "Vocabularies cannot contain rare words",
      ],
      answer: 1,
      explanation: "In the lab, adding the test sentences drops the unknown rate to 0%.",
    },
    {
      question: "What does an attention mask contain?",
      options: ["The token IDs", "1 for real tokens and 0 for padding", "Word frequencies", "The labels"],
      answer: 1,
      explanation: "The model uses it to ignore padded positions.",
    },
    {
      question: "Raising the minimum frequency from 1 to 5 in the lab…",
      options: [
        "…grows the vocabulary and lowers the unknown rate",
        "…shrinks the vocabulary from 17,123 to 3,864 and raises unknown test tokens from 5.20% to 15.53%",
        "…changes nothing",
        "…removes the special tokens",
      ],
      answer: 1,
      explanation: "Fewer entries cover less of new text.",
    },
    {
      question: "Which ID does a word outside the vocabulary get?",
      options: ["A random ID", "The [UNK] ID", "The [PAD] ID", "It is skipped"],
      answer: 1,
      explanation: "All unknown words share one ID, so the model cannot tell them apart.",
    },
    {
      question: "Why might a decoder-only language model pad on the left when generating?",
      options: [
        "Left padding uses less memory",
        "So that the last position of every row is a real token, where the next token is generated",
        "Because masks only work on the left",
        "It is required by Unicode",
      ],
      answer: 1,
      explanation: "With right padding, the last position of a short row would be padding.",
    },
  ],

  glossary: [
    { term: "Vocabulary", definition: "The fixed mapping between tokens and integer IDs." },
    { term: "Special tokens", definition: "Reserved entries such as [PAD], [UNK], [BOS], [EOS], [CLS], [SEP]." },
    { term: "Out-of-vocabulary (OOV)", definition: "A token not in the vocabulary; it is encoded as [UNK]." },
    { term: "min_freq", definition: "The minimum training count for a token to get its own ID." },
    { term: "Padding", definition: "Filling short sequences with a dummy ID so a batch is rectangular." },
    { term: "Truncation", definition: "Cutting sequences longer than a maximum length." },
    { term: "Attention mask", definition: "A 0/1 tensor marking real tokens (1) and padding (0)." },
    { term: "Leakage", definition: "Letting information from evaluation data into anything fitted during training." },
  ],

  references: [
    {
      title: "torch.nn.utils.rnn.pad_sequence",
      source: "PyTorch documentation",
      url: "https://docs.pytorch.org/docs/main/generated/torch.nn.utils.rnn.pad_sequence.html",
      note: "Pads a list of variable-length tensors with a padding value, as in the code example.",
    },
    {
      title: "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding",
      source: "Jacob Devlin, Ming-Wei Chang, Kenton Lee & Kristina Toutanova, arXiv:1810.04805",
      url: "https://arxiv.org/abs/1810.04805",
      note: "A 30,000-token WordPiece vocabulary with special tokens added to every input.",
    },
    {
      title: "Neural Machine Translation of Rare Words with Subword Units",
      source: "Rico Sennrich, Barry Haddow & Alexandra Birch, ACL 2016 (arXiv:1508.07909)",
      url: "https://arxiv.org/abs/1508.07909",
      note: "Fixed vocabularies make rare and unknown words an open problem; subword units address it.",
    },
    {
      title: "Seeing stars: Exploiting class relationships for sentiment categorization with respect to rating scales",
      source: "Bo Pang & Lillian Lee, ACL 2005; Sentence Polarity Dataset v1.0",
      url: "https://www.cs.cornell.edu/people/pabo/movie-review-data/",
      note: "The sentences used in the lab.",
    },
  ],

  next: [
    { pathSlug: "nlp-language-models", topicSlug: "word-sentence-representations", reason: "Turning token IDs into features a classifier can use." },
    { pathSlug: "nlp-language-models", topicSlug: "embeddings", reason: "The table each ID indexes into." },
  ],

  teaching: {
    notes: [
      "Do the exercise’s three-sentence vocabulary on the board first; then the lab’s numbers make sense.",
      "Show the leakage checkbox early: it is the most common real-world mistake in this topic.",
      "Connect the mask to `attention_mask` in a Hugging Face tokenizer output so students recognise it later.",
    ],
    demo: "Call a Hugging Face tokenizer with `padding=True, truncation=True, max_length=12` on three sentences and print `input_ids`, `attention_mask` and the decoded tokens.",
    discussion: [
      "What would you do with a word seen once in training: keep it, or map it to [UNK]? Why?",
      "When should truncation keep the start of a document, and when the end?",
      "How could a rising OOV rate in production be used as an alert?",
    ],
    misconceptions: [
      "Token IDs carry meaning in their size (ID 5 is “closer” to 6).",
      "Padding has no effect if you ignore it in the loss.",
      "A vocabulary can be rebuilt on new data without retraining.",
    ],
    challenge: {
      prompt: "A sentence-averaging model gives a different score for the same sentence depending on which other sentences share its batch. Find the likely bug.",
      answer: [
        { type: "p", text: "Padding is included in the average: the sentence is padded to the batch’s longest sequence, so the number of [PAD] vectors averaged in depends on the batch." },
        { type: "p", text: "Fix: multiply by the mask and divide by the mask’s sum (the real length) instead of the padded length." },
      ],
    },
  },
};
