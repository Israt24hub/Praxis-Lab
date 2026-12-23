import type { Lesson } from "../../types/content";

/*
 * Tokenization. Our BPE (src/lib/bpe.ts) reproduces subword-nmt's merges and segmentations, our
 * WordPiece reproduces Hugging Face tokenizers (tests/nlp.test.ts); GPT-2 and GPT-4 tokens come
 * from the gpt-tokenizer package. Every quoted count is asserted in tests/nlp.test.ts. The code
 * output was produced by running the script.
 */
export const tokenization: Lesson = {
  id: "tokenization",
  pathSlug: "nlp-language-models",
  topicSlug: "tokenization",
  title: "Tokenization",
  summary:
    "A model reads tokens, not text. Whole words leave rare words out; single characters make sequences long. Subword tokenizers — BPE and WordPiece — learn a vocabulary of frequent pieces from data, so common words stay whole and any new word can still be spelled.",
  level: "intermediate",
  minutes: [50, 70],
  objectives: [
    "Compare **word, character and subword** tokenization on vocabulary size, sequence length and unknown words",
    "Run **byte-pair encoding** by hand: count pairs, merge the most frequent, repeat",
    "Explain how **WordPiece** segments a word and how **byte-level BPE** (GPT-2, GPT-4) avoids unknown tokens",
    "**Count tokens** for the same text under different tokenizers and explain the differences",
  ],
  prerequisites: [
    { label: "Text preprocessing", href: "/learn/nlp-language-models/text-preprocessing" },
    { label: "Probability and statistics", href: "/learn/math-foundations/probability-statistics" },
  ],

  intro: [
    {
      type: "p",
      text: "Every NLP model has a fixed **vocabulary**: a list of tokens it has an entry for. Tokenization decides what those tokens are and how any text — including text the model never saw — is cut into them.",
    },
    {
      type: "p",
      text: "There are three broad choices. **Words** are meaningful but endless: names, typos and new coinages keep appearing. **Characters** are few but each carries little meaning, and sentences become long. **Subwords** sit in between: a learned vocabulary of frequent character sequences, from single letters up to whole words.",
    },
  ],

  why: [
    {
      type: "p",
      text: "Tokenization sets what a model can represent and how much work it does. In the lab, the sentence “The unbelievably good screenplay made the filmmakers cry.” is 57 characters, 9 words, 12 pieces for our BPE, 13 for our WordPiece, 9 tokens for GPT-2 and 10 for GPT-4. Language-model prices, context limits and speed are all counted in tokens.",
    },
    {
      type: "p",
      text: "It also decides what is unknown. Our 4,000-piece WordPiece vocabulary was learned from movie reviews and has no entry for “😀”, so the emoji becomes [UNK] — the model cannot tell it from any other unknown symbol. GPT-2 and GPT-4 work on bytes and never produce an unknown token.",
    },
  ],

  explanation: {
    beginner: [
      {
        type: "p",
        text: "**Byte-pair encoding (BPE)** learns its pieces from a pile of text. Start with every word spelled out letter by letter. Count which two neighbouring symbols appear together most often — in English, “t” followed by “h”. Glue that pair into one new symbol, “th”, everywhere. Count again and repeat. Each glue step is a **merge**; after a few thousand merges, frequent words are single symbols and rare words are made of a few frequent pieces.",
      },
      {
        type: "p",
        text: "To tokenize new text, apply the learned merges in the same order. “unbelievably” becomes “un”, “believ”, “ably” — pieces the model has seen many times in other words.",
      },
      {
        type: "p",
        text: "**WordPiece**, used by BERT, works on the same idea but tokenizes by taking the longest piece from its vocabulary that matches the start of the word, then the longest that continues it (written with “##”), and so on. If it cannot spell a word, the whole word becomes [UNK].",
      },
      {
        type: "p",
        text: "**Byte-level BPE**, used by GPT-2 and GPT-4, runs BPE on the bytes of UTF-8 text rather than on characters. Since there are only 256 possible bytes, every text can be written with the vocabulary: nothing is ever unknown, though a rare character may take several tokens.",
      },
    ],
    technical: [
      {
        type: "p",
        text: "**BPE training** (Sennrich et al., adapting Gage’s compression algorithm): represent each word type with its frequency as a symbol sequence ending in an end-of-word marker (“</w>”); repeatedly find the most frequent adjacent pair over the weighted vocabulary, add the merged symbol, and replace the pair. The merge list (ordered) is the model; the vocabulary is the initial symbols plus one new symbol per merge. **Encoding** a word repeatedly applies the lowest-ranked (earliest-learned) merge present until none applies.",
      },
      {
        type: "p",
        text: "**WordPiece** (Schuster & Nakajima, built for an unbounded vocabulary in voice search; later used in Google’s translation system and BERT) also grows a vocabulary greedily from characters. Wu et al. state the goal as choosing D wordpieces so that the segmented training corpus has as few wordpieces as possible, and used 8k–32k of them. At inference, BERT’s implementation takes the longest match first with a “##” continuation prefix and maps a word to [UNK] if no segmentation exists. BERT uses a 30,000-token WordPiece vocabulary.",
      },
      {
        type: "p",
        text: "**Byte-level BPE** (GPT-2) needs a base vocabulary of only 256 byte values, so it covers all Unicode text, and it prevents merges across character categories (letters, digits, punctuation) except for spaces — which is why a leading space belongs to the following word’s token. GPT-2’s vocabulary has 50,257 tokens; the `cl100k_base` encoding used by GPT-4 has about 100,000, and in the lab it splits digit runs into groups of up to three (“2026” → 202 · 6). Case is part of tokens too: in GPT-2 “hello” and “ hello” are one token each, “HELLO” is three.",
      },
      {
        type: "p",
        text: "**Trade-offs.** Larger vocabularies give shorter sequences but larger embedding tables and rarer tokens; the tokenizer’s training data shapes which text is cheap. Petrov et al. measured the same text translated into different languages and found tokenized lengths differing by up to 15 times, even for tokenizers built for many languages — a reason to count tokens on text like your own rather than assume.",
      },
    ],
  },

  analogy: {
    title: "Abbreviations in a notebook",
    blocks: [
      {
        type: "p",
        text: "Someone taking notes in lectures starts writing “th” as one squiggle because it comes up constantly, then “the”, then “tion”. Common words soon take one stroke; a rare name is still written letter by letter, using the squiggles where they fit. BPE learns its squiggles the same way: by frequency in the text it was trained on.",
      },
      {
        type: "p",
        text: "Where the analogy fails: the note-taker understands the words. BPE’s pieces are purely statistical; “un” in “under” and “un” in “unhappy” are the same token whatever they mean.",
      },
    ],
  },

  workedExample: {
    title: "Three BPE merges by hand",
    blocks: [
      { type: "p", text: "A toy corpus of word counts: **low** ×5, **lower** ×2, **newest** ×6, **widest** ×3, spelled with an end marker:" },
      { type: "p", text: "`l o w</w>` ×5 · `l o w e r</w>` ×2 · `n e w e s t</w>` ×6 · `w i d e s t</w>` ×3" },
      {
        type: "table",
        caption: "Most frequent adjacent pair at each step",
        head: ["Step", "Pair counts (top)", "Merge", "Corpus after the merge"],
        rows: [
          ["1", "s t</w>: 6 + 3 = **9**; e s: 9; w e: 8; l o: 7", "s + t</w> → st</w>", "l o w</w> · l o w e r</w> · n e w e st</w> · w i d e st</w>"],
          ["2", "e st</w>: **9**; w e: 8; l o: 7", "e + st</w> → est</w>", "… · n e w est</w> · w i d est</w>"],
          ["3", "l o: **7**; n e: 6; e w: 6", "l + o → lo", "lo w</w> · lo w e r</w> · n e w est</w> · w i d est</w>"],
        ],
      },
      {
        type: "p",
        text: "In step 1, “s t</w>” and “e s” tie at 9. subword-nmt and the lab break ties by comparing the pairs themselves, so “s t</w>” (which sorts after “e s”) goes first; another rule would only change the order. A new word such as “lowest” is then spelled `lo w est</w>`: three known pieces, no unknown token.",
      },
      {
        type: "p",
        text: "On the real training sentences the lab learns 3,000 merges in about a second. The first four are t + h (16,622 times), i + n (12,459), a + n (9,685) and th + e</w>. After 3,000 merges, “screenplay” and “filmmakers” are single tokens, “unbelievably” is un@@ · believ@@ · ably, and “cry” is c@@ · ry — common enough in English, but rare in these reviews.",
      },
    ],
  },

  math: {
    blocks: [
      { type: "equation", expression: "(a*, b*) = argmax_(a,b) Σ_w count(w) · #{i : s_i(w) = a, s_(i+1)(w) = b}", meaning: "BPE’s next merge: the adjacent symbol pair with the highest frequency, weighted by word counts." },
      { type: "equation", expression: "|V| = |initial symbols| + number of merges", meaning: "Vocabulary size after training (134 + 3,000 in the lab)." },
      { type: "equation", expression: "fertility = tokens / words,   characters per token = characters / tokens", meaning: "Two ways to compare how compactly tokenizers encode the same text." },
    ],
    notation: [
      { symbol: "w, count(w)", meaning: "A word type in the training text and how often it occurs" },
      { symbol: "s_i(w)", meaning: "The i-th symbol of word w in its current segmentation" },
      { symbol: "V", meaning: "The tokenizer’s vocabulary" },
    ],
  },

  process: {
    title: "Choosing and checking a tokenizer",
    steps: [
      { title: "Use the model’s own tokenizer", text: "A pretrained model only understands the tokenizer it was trained with; never swap it." },
      { title: "For a new model, pick a scheme", text: "Subword (BPE, WordPiece, unigram) is the default; byte-level if any input text must be representable." },
      { title: "Train it on representative text", text: "The training text decides which strings get short encodings." },
      { title: "Choose the vocabulary size", text: "Trade sequence length against embedding-table size; compare a few sizes on validation text." },
      { title: "Inspect real examples", text: "Look at rare words, numbers, code, emoji and names; count [UNK] and characters per token." },
      { title: "Freeze and version it", text: "The tokenizer is part of the model; changing it invalidates the trained embeddings." },
    ],
  },

  interactive: {
    component: "tokenizer-lab",
    kind: "computation",
    intro:
      "Type any English text and see it tokenized six ways: words, characters, a BPE learned in your browser from the 8,530 training sentences, a 4,000-piece WordPiece vocabulary, and the real GPT-2 and GPT-4 vocabularies (downloaded only when you select them). The table compares token counts, and “Watch BPE learn” replays the merges one batch at a time.",
    tryThis: [
      "With “Our BPE” selected, move “Merges learned so far” from 0 to 3,000 and watch the sentence shrink.",
      "Read the most recent merges at 10, 300 and 3,000. What kinds of pieces does BPE learn late?",
      "Switch to Our WordPiece, then to the “Accents, emoji, numbers” preset. Where does [UNK] appear?",
      "Select GPT-2 and GPT-4 and compare their token counts for each preset.",
      "Type the same word in lowercase, Title case and UPPERCASE and compare GPT-2’s tokens.",
    ],
    expect: [
      { action: "BPE merges slider on the plain sentence", result: "50 tokens with no merges (letters and the full stop), 38 after 50, 24 after 300, 12 after 3,000." },
      { action: "Most recent merges", result: "Early merges are letter pairs such as t + h; late ones join larger pieces into whole words." },
      { action: "WordPiece on the emoji preset", result: "“😀” becomes [UNK]; “café” is c ##af ##é; the date is split into many pieces." },
      { action: "Token counts", result: "Plain sentence: GPT-2 9, GPT-4 10. The two very long words: GPT-2 20, GPT-4 22, our BPE 36, our WordPiece 33." },
      { action: "Case", result: "In GPT-2, “hello” is one token but “HELLO” is three." },
    ],
  },

  code: {
    label: "bpe_from_scratch.py",
    language: "Python",
    source: `from collections import Counter

from nltk.corpus import sentence_polarity

# Word frequencies from the movie-review sentences, each word spelled as characters + end marker.
counts = Counter(w for s in sentence_polarity.sents() for w in s)
vocab = {tuple(w[:-1]) + (w[-1] + "</w>",): n for w, n in counts.items()}

def pair_counts(vocab):
    pairs = Counter()
    for symbols, n in vocab.items():
        for a, b in zip(symbols, symbols[1:]):
            pairs[a, b] += n
    return pairs

def merge(pair, vocab):
    out = {}
    for symbols, n in vocab.items():
        s, i = [], 0
        while i < len(symbols):
            if i < len(symbols) - 1 and (symbols[i], symbols[i + 1]) == pair:
                s.append(symbols[i] + symbols[i + 1])
                i += 2
            else:
                s.append(symbols[i])
                i += 1
        out[tuple(s)] = n
    return out

merges = []
for step in range(1000):
    pairs = pair_counts(vocab)
    best, n = max(pairs.items(), key=lambda kv: (kv[1], kv[0]))
    vocab = merge(best, vocab)
    merges.append(best)
    if step < 5:
        print(f"merge {step + 1}: {best[0]} + {best[1]}  ({n} times)")

def segment(word, merges):
    s = list(word[:-1]) + [word[-1] + "</w>"]
    for a, b in merges:                      # apply merges in the order they were learned
        i = 0
        while i < len(s) - 1:
            if s[i] == a and s[i + 1] == b:
                s[i : i + 2] = [a + b]
            else:
                i += 1
    return s

for w in ["unbelievably", "screenplay", "sooooo", "filmmaking"]:
    print(w, "->", " ".join(segment(w, merges)))
symbols = {sym for word in vocab for sym in word}
print("symbols in use after 1,000 merges:", len(symbols))`,
    walkthrough: [
      { lines: "6–7", text: "Count every word in the 10,662 sentences and spell it as characters, with “</w>” on the last one." },
      { lines: "9–14", text: "Count adjacent symbol pairs, weighted by word frequency." },
      { lines: "16–28", text: "Replace every occurrence of the chosen pair with one merged symbol." },
      { lines: "30–37", text: "1,000 merges: always the most frequent pair (ties broken by the pair itself, as subword-nmt does)." },
      { lines: "39–48", text: "Segment a new word by applying the merges in the order they were learned." },
      { lines: "50–53", text: "Segment four words and count the symbols in use." },
    ],
    shapes: [
      { name: "counts", shape: "21,401 word types", meaning: "Word frequencies in all sentences" },
      { name: "vocab", shape: "dict: symbol tuple → count", meaning: "Each word type in its current segmentation" },
      { name: "merges", shape: "1,000 pairs", meaning: "The learned merge list, in order — this is the tokenizer" },
    ],
    output: {
      label: "Output",
      text: `merge 1: t + h  (20784 times)
merge 2: i + n  (15611 times)
merge 3: a + n  (12179 times)
merge 4: th + e</w>  (10139 times)
merge 5: e + r  (9666 times)
unbelievably -> un beli ev ably</w>
screenplay -> screen play</w>
sooooo -> s oo oo o</w>
filmmaking -> filmma king</w>
symbols in use after 1,000 merges: 1134`,
      note: "Produced by running the script. It learns from all 10,662 sentences rather than the lab’s 8,530 training sentences, so the counts are higher, and with 1,000 merges rather than 3,000 some words are split further (“unbelievably” is un · beli · ev · ably here, un · believ · ably in the lab at 3,000). This simple version is slow; real implementations update pair counts incrementally.",
    },
  },

  useCases: [
    {
      title: "Every modern language model",
      text: "BERT uses WordPiece; GPT-2, GPT-4 and many others use byte-level BPE. The tokenizer ships with the model weights.",
    },
    {
      title: "Estimating cost and context",
      text: "API prices and context windows are in tokens; counting tokens on your own text gives realistic budgets.",
    },
    {
      title: "Handling rare words and typos",
      text: "Subwords let a model reuse what it learned about “believ” and “ably” for an unseen word, instead of discarding it as unknown.",
    },
  ],

  mistakes: [
    {
      kind: "mistake",
      title: "Mixing a model with another tokenizer",
      text: "Token IDs only mean something to the model trained with them. A mismatched tokenizer gives fluent-looking garbage.",
    },
    {
      kind: "misconception",
      title: "“A token is a word”",
      text: "Tokens may be words, word pieces, punctuation, spaces or single bytes. GPT-2 needs three tokens for “HELLO”.",
    },
    {
      kind: "mistake",
      title: "Ignoring [UNK]",
      text: "A vocabulary that maps emoji, accents or code to [UNK] loses that information silently. Count unknowns on real inputs.",
    },
    {
      kind: "limitation",
      title: "Pieces carry no meaning by themselves",
      text: "BPE splits by frequency, not morphology; “c@@ ry” is a statistical artefact, not a linguistic analysis.",
    },
    {
      kind: "limitation",
      title: "Cost depends on the training text",
      text: "Text unlike the tokenizer’s training data — code, numbers, other languages — needs more tokens per character.",
    },
  ],

  exercise: {
    prompt: [
      { type: "p", text: "Corpus word counts: **hug** ×10, **pug** ×5, **pun** ×12, **bun** ×4, **hugs** ×5. Use no end-of-word marker." },
      {
        type: "list",
        ordered: true,
        items: [
          "Write the initial symbols and count every adjacent pair.",
          "Perform the first two merges.",
          "Segment “bug” and “mug” with those two merges. Which is fully representable with the vocabulary?",
          "Why does a byte-level tokenizer never need an unknown token?",
        ],
      },
    ],
    hints: [
      "“u g” appears in hug, pug and hugs.",
      "After the first merge, recount the pairs.",
      "A character never seen in training cannot be in a character-level vocabulary.",
      "How many different bytes exist?",
    ],
    solution: [
      {
        type: "p",
        text: "Symbols: b, g, h, n, p, s, u. Pairs: **u g** = 10 + 5 + 5 = 20, **u n** = 12 + 4 = 16, h u = 15, p u = 17, b u = 4, g s = 5.",
      },
      { type: "p", text: "Merge 1: u + g → **ug** (20). Recount: u n = 16, h ug = 15, p u = 12, p ug = 5, ug s = 5, b u = 4. Merge 2: u + n → **un** (16)." },
      { type: "p", text: "“bug” → b · ug (both known). “mug” → m · ug, but **m** never appeared, so with a character-level base it is unknown." },
      { type: "p", text: "All text is a sequence of the 256 possible byte values, and all of them are in the base vocabulary, so any string can be encoded — at worst one token per byte." },
    ],
  },

  quiz: [
    {
      question: "What does one BPE training step do?",
      options: [
        "Splits the longest word in two",
        "Merges the most frequent adjacent pair of symbols into a new symbol",
        "Removes the rarest symbol",
        "Assigns each word a random ID",
      ],
      answer: 1,
      explanation: "Count adjacent pairs over the (frequency-weighted) vocabulary and merge the most frequent one.",
    },
    {
      question: "How does BERT’s WordPiece tokenizer segment a word at inference time?",
      options: [
        "Random split",
        "Greedy longest match from the start, continuing with “##” pieces, else [UNK]",
        "One token per character",
        "One token per syllable",
      ],
      answer: 1,
      explanation: "It repeatedly takes the longest vocabulary entry matching the rest of the word.",
    },
    {
      question: "Why can GPT-2’s tokenizer encode any text without an unknown token?",
      options: [
        "Its vocabulary contains every word",
        "It works on bytes, and all 256 byte values are in its base vocabulary",
        "It drops unknown characters",
        "It lowercases everything first",
      ],
      answer: 1,
      explanation: "Byte-level BPE can always fall back to single-byte tokens.",
    },
    {
      question: "With more BPE merges, what happens to a typical sentence’s length in tokens and to the vocabulary size?",
      options: ["Both shrink", "Length shrinks, vocabulary grows", "Length grows, vocabulary shrinks", "Neither changes"],
      answer: 1,
      explanation: "Each merge adds one vocabulary entry and can only shorten sequences: 50 → 12 tokens for the lab’s sentence.",
    },
    {
      question: "Why should you count tokens on your own text rather than rely on an average like “one token ≈ four characters”?",
      options: [
        "Averages are always exactly right",
        "Token counts depend on how similar the text is to the tokenizer’s training data",
        "Tokenizers are random",
        "Only words count",
      ],
      answer: 1,
      explanation: "Long rare words, code, numbers and other languages can need far more tokens per character, as the lab shows.",
    },
  ],

  glossary: [
    { term: "Token", definition: "The unit a model reads: a word, word piece, character or byte sequence." },
    { term: "Vocabulary", definition: "The fixed list of tokens a model has embeddings for." },
    { term: "Byte-pair encoding (BPE)", definition: "Learning subword units by repeatedly merging the most frequent adjacent pair." },
    { term: "Merge list", definition: "The ordered pairs BPE learned; applying them in order tokenizes new text." },
    { term: "WordPiece", definition: "A subword scheme used by BERT; inference by greedy longest match with “##” continuations." },
    { term: "Byte-level BPE", definition: "BPE over UTF-8 bytes, so any text can be encoded." },
    { term: "[UNK]", definition: "The token for anything the vocabulary cannot represent." },
    { term: "Fertility", definition: "Average number of tokens per word for a tokenizer on some text." },
  ],

  references: [
    {
      title: "Neural Machine Translation of Rare Words with Subword Units",
      source: "Rico Sennrich, Barry Haddow & Alexandra Birch, ACL 2016 (arXiv:1508.07909)",
      url: "https://arxiv.org/abs/1508.07909",
      note: "Adapts byte pair encoding (Gage, 1994) to word segmentation, so rare and unknown words are encoded as sequences of subword units.",
    },
    {
      title: "Japanese and Korean Voice Search",
      source: "Mike Schuster & Kaisuke Nakajima, ICASSP 2012",
      url: "https://ieeexplore.ieee.org/document/6289079",
      note: "Describes the techniques Google used to deal with an infinite vocabulary in voice search: the origin of the WordPiece model.",
    },
    {
      title: "Google’s Neural Machine Translation System: Bridging the Gap between Human and Machine Translation",
      source: "Yonghui Wu et al., arXiv:1609.08144, 2016",
      url: "https://arxiv.org/abs/1609.08144",
      note: "Section 4.1: choosing D wordpieces so the segmented corpus is as short as possible; 8k–32k wordpieces in practice.",
    },
    {
      title: "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding",
      source: "Jacob Devlin, Ming-Wei Chang, Kenton Lee & Kristina Toutanova, arXiv:1810.04805",
      url: "https://arxiv.org/abs/1810.04805",
      note: "Uses WordPiece embeddings with a vocabulary of about 30,000 tokens.",
    },
    {
      title: "Language Models are Unsupervised Multitask Learners",
      source: "Alec Radford, Jeffrey Wu, Rewon Child, David Luan, Dario Amodei & Ilya Sutskever, OpenAI technical report, 2019 (GPT-2); copy hosted by the Bau lab",
      url: "https://papers.baulab.info/papers/Radford-2018.pdf",
      note: "Section 2.2: byte-level BPE needs a base vocabulary of only 256 and is kept from merging across character categories; section 2.3: a vocabulary of 50,257.",
    },
    {
      title: "How to count tokens with tiktoken",
      source: "OpenAI Cookbook",
      url: "https://cookbook.openai.com/examples/how_to_count_tokens_with_tiktoken",
      note: "Which encoding each OpenAI model uses: cl100k_base for GPT-4 and GPT-3.5 Turbo, r50k_base (gpt2) for GPT-3-era models.",
    },
    {
      title: "Language Model Tokenizers Introduce Unfairness Between Languages",
      source: "Aleksandar Petrov, Emanuele La Malfa, Philip H. S. Torr & Adel Bibi, NeurIPS 2023 (arXiv:2305.15425)",
      url: "https://arxiv.org/abs/2305.15425",
      note: "The same text translated into different languages can differ up to 15-fold in tokenized length.",
    },
  ],

  next: [
    { pathSlug: "nlp-language-models", topicSlug: "vocabulary-token-ids", reason: "From tokens to the integer IDs, padding and masks a model receives." },
    { pathSlug: "nlp-language-models", topicSlug: "embeddings", reason: "What a model does with each token ID once it has one." },
  ],

  teaching: {
    notes: [
      "Do the toy BPE example on the board before the lab; students then recognise the merges as they appear.",
      "Have students guess token counts for each preset before revealing them.",
      "The case and leading-space behaviour of GPT-2 tokens surprises most people; use it to show that tokens are not words.",
    ],
    demo: "Train a BPE tokenizer with Hugging Face tokenizers on a small text file at two vocabulary sizes and compare segmentations of the same paragraph.",
    discussion: [
      "Why might a code model want a different tokenizer from a chat model?",
      "Is it fair that some kinds of text cost more tokens than others? Who pays?",
      "What would go wrong if a tokenizer lowercased its input?",
    ],
    misconceptions: [
      "Tokens are words.",
      "Subword pieces correspond to morphemes.",
      "Any tokenizer can be used with any model.",
    ],
    challenge: {
      prompt: "Without running anything: would increasing our BPE from 3,000 to 30,000 merges, learned on the same 8,530 sentences, be a good idea? Argue both sides.",
      answer: [
        { type: "p", text: "For: almost every training word would become a single token, so sentences get shorter." },
        { type: "p", text: "Against: the training text has only about 17,000 distinct words, so most new tokens would be rare words seen a handful of times — too rare to learn good embeddings for — and new text would still fall back to small pieces. A vocabulary should be sized to the data available to train the model." },
      ],
    },
  },
};
