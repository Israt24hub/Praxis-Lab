import type { Lesson } from "../../types/content";

/*
 * Embeddings. The lab's 50-dimensional word2vec vectors were trained for this site
 * (tests/fixtures/make_text_data.py) and stored as 8-bit values; neighbours, analogies, cosine
 * similarity and PCA in src/lib/embeddings.ts match gensim and scikit-learn on those stored vectors
 * (tests/nlp.test.ts), where every quoted number is asserted. The code output was produced by
 * running the script with gensim.
 */
export const embeddings: Lesson = {
  id: "embeddings",
  pathSlug: "nlp-language-models",
  topicSlug: "embeddings",
  title: "Embeddings",
  summary:
    "An embedding gives every token a dense vector, learned so that words used in similar contexts end up close together. That makes “film” and “movie” neighbours — and also “good” and “bad”, which appear in the same places. Embeddings copy whatever associations their training text contains.",
  level: "intermediate",
  minutes: [50, 70],
  objectives: [
    "Explain an **embedding layer** as a lookup table indexed by token IDs",
    "Compute and interpret **cosine similarity**, nearest neighbours and analogies",
    "Explain why **distributional** similarity puts antonyms close together",
    "Measure an **association** along a direction in the space and recognise inherited bias",
  ],
  prerequisites: [
    { label: "Vocabulary and token IDs", href: "/learn/nlp-language-models/vocabulary-token-ids" },
    { label: "Word and sentence representations", href: "/learn/nlp-language-models/word-sentence-representations" },
    { label: "Linear algebra essentials", href: "/learn/math-foundations/linear-algebra-essentials" },
  ],

  intro: [
    {
      type: "p",
      text: "In a bag of words, every word is its own axis, unrelated to every other. An **embedding** instead maps each token to a short vector of real numbers — here 50 — so that tokens can share information: if “film” and “movie” have similar vectors, what a model learns about one partly transfers to the other.",
    },
    {
      type: "p",
      text: "The lab uses word2vec vectors trained for this site on 2,760,682 words of public-domain books and speeches (Project Gutenberg selections, US inaugural and State of the Union addresses) plus the movie-review training sentences. 10,000 words are included, each stored as 50 numbers.",
    },
  ],

  why: [
    {
      type: "p",
      text: "Embeddings are the first layer of every neural NLP model. Understanding what their geometry means — and does not mean — prevents over-reading it. In the lab, the nearest neighbour of “film” is “movie” (cosine 0.93), but the second-nearest neighbour of “good” is “bad” (0.74): similarity of use, not of meaning.",
    },
    {
      type: "p",
      text: "Embeddings also carry associations from their text. Along the direction from “he” to “she”, “nurse” and “maid” sit far on the “she” side and “professor” and “soldier” on the “he” side. A model built on these vectors starts with those associations unless someone measures and handles them.",
    },
  ],

  explanation: {
    beginner: [
      {
        type: "p",
        text: "**A lookup table.** An embedding layer is a table with one row per vocabulary ID. Token ID 4 means “take row 4”. During training the rows are adjusted like any other weights.",
      },
      {
        type: "p",
        text: "**Learning from context.** word2vec learns the rows from raw text alone: it trains vectors so that a word’s vector predicts the words around it. Words that appear in similar company end up with similar vectors.",
      },
      {
        type: "p",
        text: "**Cosine similarity** measures the angle between two vectors: 1 for the same direction, 0 for unrelated, negative for opposite directions. The **nearest neighbours** of a word are the words with the highest cosine to it.",
      },
      {
        type: "p",
        text: "**Same company is not same meaning.** “good” and “bad” fill the same slots (“a ___ film”, “very ___”), so they end up close. A sentiment model needs to separate them, which is something a downstream model learns, not something the embedding gives for free.",
      },
    ],
    technical: [
      {
        type: "p",
        text: "**Embedding layer.** E ∈ ℝ^{|V|×d}; for a token with ID i, e = E[i] — equivalent to multiplying a one-hot vector by E, but implemented as indexing. Embeddings are either learned with the task, initialised from pretrained vectors (frozen or fine-tuned), or produced in context by a pretrained transformer.",
      },
      {
        type: "p",
        text: "**word2vec skip-gram with negative sampling** (Mikolov et al.) maximises log σ(u_o·v_c) + Σ_k log σ(−u_k·v_c) for each observed (centre, context) pair, with k negative words drawn from a noise distribution P_n(w); frequent words are also subsampled. The lab’s vectors: skip-gram, 50 dimensions, window 5, minimum count 5, 5 negative samples, 10 epochs.",
      },
      {
        type: "p",
        text: "**Geometry.** Cosine similarity cos(a, b) = a·b / (‖a‖‖b‖). Analogies “a : b :: c : ?” are answered by the word nearest to b − a + c (unit vectors, the three inputs excluded), as gensim’s `most_similar` does; they worked strikingly on vectors trained on very large corpora (Mikolov et al. trained on 1.6 billion words) and often fail on small ones, as here. PCA to two dimensions is useful for intuition but keeps only the two directions of largest variance.",
      },
      {
        type: "p",
        text: "**Bias.** Bolukbasi et al. showed that even embeddings trained on Google News encode gender stereotypes, that gender is largely captured by a direction in the space, and proposed measuring and reducing it. The lab’s simpler measure is the cosine between a word and vec(she) − vec(he). A **sentence vector** by averaging word vectors loses order and dilutes key words: “the film was good” and “the film was not good” average to vectors with cosine 0.974.",
      },
    ],
  },

  analogy: {
    title: "Seating plans at a wedding",
    blocks: [
      {
        type: "p",
        text: "Guess who knows whom from a wedding seating plan: people at the same table are probably connected. word2vec does the same with words: words that keep sitting next to the same neighbours get placed close together. Rivals can end up at the same table, too — just as “good” and “bad” do.",
      },
      {
        type: "p",
        text: "Where the analogy fails: a word has thousands of “tables” (contexts), and one vector has to summarise them all — so a word with several meanings, like “bank”, gets one blended position.",
      },
    ],
  },

  workedExample: {
    title: "Cosine similarity, neighbours and an analogy",
    blocks: [
      {
        type: "p",
        text: "By hand, with 3-dimensional toy vectors: a = (1, 2, 2), b = (2, 1, 2). a·b = 2 + 2 + 4 = 8, ‖a‖ = ‖b‖ = 3, so cos(a, b) = 8/9 ≈ 0.89. For c = (−1, −2, −2) = −a, cos(a, c) = −1.",
      },
      {
        type: "table",
        caption: "Nearest neighbours in the lab’s vectors",
        head: ["Word", "Five nearest (cosine)"],
        rows: [
          ["film", "movie 0.93, documentary 0.84, remake 0.84, hollywood 0.84, comedy 0.83"],
          ["good", "natured 0.80, **bad 0.74**, herein 0.72, humoured 0.71, hearty 0.70"],
          ["boring", "frustrating 0.87, unfunny 0.87, predictable 0.86, formulaic 0.85, oddly 0.85"],
          ["monday", "tuesday 0.86, afore 0.81, fortnight 0.80, morrow 0.78, week 0.77"],
        ],
      },
      {
        type: "p",
        text: "The neighbours show the training text: “good-natured” and “good humoured” from 19th-century novels, “afore” and “morrow” from old English. Words from the movie reviews cluster sensibly.",
      },
      {
        type: "table",
        caption: "Analogies: nearest word to b − a + c",
        head: ["a : b :: c : ?", "Top answers", "Expected"],
        rows: [
          ["good : better :: bad : ?", "**worse**, funnier, smarter", "worse — first"],
          ["he : his :: she : ?", "**her**, cecilia's, elinor's", "her — first"],
          ["two : three :: four : ?", "six, fifty, **five**", "five — third"],
          ["france : paris :: england : ?", "naples, lodging, castle", "london — seventh"],
          ["man : king :: woman : ?", "solomon, david, leah", "queen — not in the top 20"],
        ],
      },
      {
        type: "p",
        text: "The famous king − man + woman ≈ queen fails here: in this text “king” lives among biblical kings (its nearest neighbours are babylon, balak and nebuchadnezzar). Analogies reflect the corpus, and a small corpus gives noisy geometry.",
      },
    ],
  },

  math: {
    blocks: [
      { type: "equation", expression: "e = E[i] = onehot(i)ᵀ E", meaning: "An embedding lookup is a row selection." },
      { type: "equation", expression: "cos(a, b) = a·b / (‖a‖ ‖b‖)", meaning: "Cosine similarity between two vectors." },
      { type: "equation", expression: "log σ(u_o · v_c) + Σ_(k=1..K) log σ(−u_(n_k) · v_c)", meaning: "Skip-gram negative-sampling objective for a centre word c and a context word o, with K sampled negatives n_k." },
      { type: "equation", expression: "answer(a : b :: c) = argmax_(w ∉ {a, b, c}) cos(w, b̂ − â + ĉ)", meaning: "Analogy by vector offset, with unit vectors." },
      { type: "equation", expression: "proj(w) = cos( w, vec(she) − vec(he) )", meaning: "The lab’s association measure along a he–she direction." },
    ],
    notation: [
      { symbol: "E", meaning: "Embedding matrix, |V| rows of d numbers (here 10,000 × 50)" },
      { symbol: "v_c, u_o", meaning: "Input (centre) and output (context) vectors in word2vec" },
      { symbol: "σ", meaning: "Logistic sigmoid" },
      { symbol: "â", meaning: "The vector a scaled to length 1" },
    ],
  },

  process: {
    title: "Using embeddings responsibly",
    steps: [
      { title: "Choose a source", text: "Train with the task, start from pretrained vectors, or use a pretrained contextual model." },
      { title: "Check the training text", text: "Its era, domain and language decide what “similar” means." },
      { title: "Inspect neighbours", text: "Look at nearest words for terms that matter to your task." },
      { title: "Measure associations", text: "Project relevant words onto directions such as he–she and compare." },
      { title: "Evaluate downstream", text: "Similarity tests are not task performance; measure on the real task." },
      { title: "Document limits", text: "Record the corpus, settings and known associations with the vectors." },
    ],
  },

  interactive: {
    component: "embedding-lab",
    kind: "computation",
    intro:
      "10,000 word vectors of 50 numbers each, loaded into your browser. Find any word’s nearest neighbours, try analogies, place words along the he–she direction, map a set of words to two dimensions with PCA, and compare sentences by averaging their word vectors — including a classifier trained on those averages.",
    tryThis: [
      "Look up film, good and boring. Which neighbours make sense? Which come from old books?",
      "Run the five preset analogies and note where the expected answer lands.",
      "Read the he–she chart: which words land on each side, and why might “husband” be on the “she” side?",
      "Map “People”, then “Films and feelings”. Do the clusters match your intuition?",
      "Compare “the film was good” with “the film was not good”, then train the averaged-vector classifier.",
    ],
    expect: [
      { action: "Neighbours", result: "film → movie (0.93); good → natured, bad (0.74); boring → frustrating, unfunny, predictable." },
      { action: "Analogies", result: "worse and her come first; five is third; london seventh; queen is not in the top 20 (solomon, david, leah lead)." },
      { action: "he–she direction", result: "maid 0.39, mother 0.38, husband 0.38 and nurse 0.37 lean to “she”; actor −0.31, professor −0.31 and soldier −0.29 to “he”." },
      { action: "Averaging two sentences", result: "Cosine 0.974: one “not” barely moves the average." },
      { action: "Averaged-vector classifier", result: "66.3% on the 2,132 test sentences, against 76.0% for TF-IDF." },
    ],
  },

  code: {
    label: "train_word2vec.py",
    language: "Python",
    source: `import re

from gensim.models import Word2Vec
from nltk.corpus import gutenberg, inaugural, sentence_polarity, state_union

word = re.compile(r"[a-z]+(?:'[a-z]+)?")
corpus = []
for c in (gutenberg, inaugural, state_union):                 # public-domain books and speeches
    for f in c.fileids():
        for s in re.split(r"[.!?;]\\s+", c.raw(f).lower()):
            if len(toks := word.findall(s)) > 2:
                corpus.append(toks)
corpus += [t for s in sentence_polarity.sents() if len(t := word.findall(" ".join(s))) > 2]
print(f"{sum(map(len, corpus)):,} tokens in {len(corpus):,} sentences")

model = Word2Vec(corpus, vector_size=50, window=5, min_count=5, sg=1, negative=5, epochs=10, workers=1, seed=1)
kv = model.wv
print("vocabulary:", len(kv))
print("good  ->", [w for w, _ in kv.most_similar("good", topn=6)])
print("film  ->", [w for w, _ in kv.most_similar("film", topn=6)])
print("similarity(good, bad) = %.2f, (film, movie) = %.2f" % (kv.similarity("good", "bad"), kv.similarity("film", "movie")))
print("man : king :: woman : ?", [w for w, _ in kv.most_similar(positive=["king", "woman"], negative=["man"], topn=4)])
print("good : better :: bad : ?", [w for w, _ in kv.most_similar(positive=["better", "bad"], negative=["good"], topn=4)])`,
    walkthrough: [
      { lines: "6–12", text: "Lowercase the books and speeches, split them into rough sentences at . ! ? ; and keep words (with apostrophes)." },
      { lines: "13–14", text: "Add the movie-review sentences and count the tokens." },
      { lines: "16", text: "Skip-gram word2vec with the lab’s settings; one worker and a seed for a repeatable result." },
      { lines: "19–21", text: "Nearest neighbours and cosine similarities." },
      { lines: "22–23", text: "Two analogies by vector offset." },
    ],
    shapes: [
      { name: "corpus", shape: "143,141 token lists", meaning: "Sentences as lists of lowercase words" },
      { name: "kv.vectors", shape: "(20,223, 50)", meaning: "One 50-number vector per word seen at least 5 times" },
    ],
    output: {
      label: "Output",
      text: `2,801,382 tokens in 143,141 sentences
vocabulary: 20223
good  -> ['natured', 'bad', 'humoured', 'blockhead', 'omen', 'hearty']
film  -> ['movie', 'documentary', 'genre', 'storytelling', 'comedy', 'scenario']
similarity(good, bad) = 0.73, (film, movie) = 0.91
man : king :: woman : ? ['solomon', 'david', 'daughter', 'leah']
good : better :: bad : ? ['funnier', 'smarter', 'worse', 'tougher']`,
      note: "Produced by running the script with gensim (about two minutes on one CPU core). The lab’s vectors were trained the same way but only on the training sentences, then rounded to 8 bits, so values differ slightly (good–bad 0.74 in the lab) while the neighbours and failed analogy are the same.",
    },
  },

  useCases: [
    {
      title: "Initialising models with little data",
      text: "Pretrained vectors give a small model knowledge of words it rarely sees in its own training set.",
    },
    {
      title: "Search and recommendation",
      text: "Nearest-neighbour search over embeddings finds related words, documents or products without exact matches.",
    },
    {
      title: "Auditing language data",
      text: "Projections like the lab’s he–she direction reveal associations in a corpus before they reach a product.",
    },
  ],

  mistakes: [
    {
      kind: "misconception",
      title: "“Close vectors mean similar meaning”",
      text: "They mean similar contexts. Antonyms such as good and bad are close because they are used in the same places.",
    },
    {
      kind: "mistake",
      title: "Trusting analogy demos",
      text: "King − man + woman ≈ queen depends on the corpus; here it fails. Treat analogies as illustrations, not evaluations.",
    },
    {
      kind: "mistake",
      title: "Reading a 2-D plot as the whole space",
      text: "PCA or t-SNE pictures drop most of the information; distances in the picture can mislead.",
    },
    {
      kind: "limitation",
      title: "One vector per word",
      text: "Static embeddings blend every sense of a word; contextual models compute a different vector for each occurrence.",
    },
    {
      kind: "limitation",
      title: "Inherited associations",
      text: "Vectors reproduce the associations of their text, including stereotypes; measuring them is the first step to handling them.",
    },
  ],

  exercise: {
    prompt: [
      { type: "p", text: "Toy 2-D embeddings: king (3, 1), queen (3, 3), man (1, 0), woman (1, 2), apple (−2, 1)." },
      {
        type: "list",
        ordered: true,
        items: [
          "Compute cos(king, queen) and cos(king, apple).",
          "Compute king − man + woman and find the nearest of the five words to it by cosine, excluding king, man and woman.",
          "With direction d = woman − man, compute the projection of king and queen onto d (dot product with d divided by ‖d‖).",
          "Why might a real embedding place “nurse” closer to “she” than to “he”, and is that a fact about nurses?",
        ],
      },
    ],
    hints: ["‖king‖ = √10.", "(3, 1) − (1, 0) + (1, 2).", "d = (0, 2), ‖d‖ = 2.", "Think about the training text."],
    solution: [
      { type: "p", text: "cos(king, queen) = (9 + 3)/(√10·√18) = 12/13.42 ≈ **0.894**. cos(king, apple) = (−6 + 1)/(√10·√5) = −5/7.07 ≈ **−0.707**." },
      { type: "p", text: "king − man + woman = (3, 3) = queen exactly, so cosine 1 with **queen** (apple: (−6 + 3)/(√18·√5) ≈ −0.32)." },
      { type: "p", text: "Projection onto d: king (3·0 + 1·2)/2 = **1**; queen (3·0 + 3·2)/2 = **3**. Queen lies further along the woman − man direction." },
      { type: "p", text: "Because in the training text “nurse” appears more often near “she” and “her”. It is a fact about the text’s usage — and its stereotypes — not about nurses." },
    ],
  },

  quiz: [
    {
      question: "What does an embedding layer do with a token ID?",
      options: ["Hashes it", "Returns the corresponding row of a learned matrix", "Counts it", "Converts it to characters"],
      answer: 1,
      explanation: "It is a lookup table; the rows are trained weights.",
    },
    {
      question: "Why is “bad” among the nearest neighbours of “good” in the lab?",
      options: [
        "They mean the same",
        "They appear in very similar contexts, which is what word2vec learns from",
        "The vectors are random",
        "They are both three or four letters long",
      ],
      answer: 1,
      explanation: "Distributional similarity reflects shared contexts, not shared meaning.",
    },
    {
      question: "What is cos(a, b) for a = (1, 2, 2) and b = (2, 1, 2)?",
      options: ["8/9", "1", "0", "9/8"],
      answer: 0,
      explanation: "a·b = 8 and both lengths are 3.",
    },
    {
      question: "In the lab, man : king :: woman : ? does not give queen. The best explanation is…",
      options: [
        "The analogy method is wrong in principle",
        "The training text, small and full of biblical kings, shapes the geometry",
        "Queen is not in the vocabulary",
        "Cosine similarity cannot be negative",
      ],
      answer: 1,
      explanation: "“king”’s neighbours are babylon, balak and nebuchadnezzar; queen is in the vocabulary but far from king − man + woman.",
    },
    {
      question: "Averaging word vectors gives “the film was good” and “the film was not good” a cosine of 0.974. What does that show?",
      options: [
        "The sentences mean the same",
        "Averaging dilutes and ignores the order and scope of words like “not”",
        "The vectors are broken",
        "Cosine similarity is always high",
      ],
      answer: 1,
      explanation: "One word among five barely moves an average.",
    },
  ],

  glossary: [
    { term: "Embedding", definition: "A dense vector representing a token, learned from data." },
    { term: "Embedding matrix", definition: "The table of all embeddings, one row per vocabulary ID." },
    { term: "word2vec", definition: "A family of methods (skip-gram, CBOW) that learn word vectors by predicting context." },
    { term: "Distributional hypothesis", definition: "Words that occur in similar contexts tend to have related meanings." },
    { term: "Cosine similarity", definition: "The cosine of the angle between two vectors, from −1 to 1." },
    { term: "Nearest neighbours", definition: "The words whose vectors have the highest cosine to a given vector." },
    { term: "Static vs contextual embedding", definition: "One vector per word type versus one vector per occurrence, computed from its context." },
    { term: "Bias direction", definition: "A vector difference, such as she − he, used to measure an association." },
  ],

  references: [
    {
      title: "Efficient Estimation of Word Representations in Vector Space",
      source: "Tomas Mikolov, Kai Chen, Greg Corrado & Jeffrey Dean, ICLR workshop 2013 (arXiv:1301.3781)",
      url: "https://arxiv.org/abs/1301.3781",
      note: "Introduces skip-gram and CBOW; vector(King) − vector(Man) + vector(Woman) close to vector(Queen) on vectors from very large data.",
    },
    {
      title: "Distributed Representations of Words and Phrases and their Compositionality",
      source: "Tomas Mikolov, Ilya Sutskever, Kai Chen, Greg Corrado & Jeffrey Dean, NeurIPS 2013 (arXiv:1310.4546)",
      url: "https://arxiv.org/abs/1310.4546",
      note: "Negative sampling and subsampling of frequent words — the objective used for the lab’s vectors.",
    },
    {
      title: "Man is to Computer Programmer as Woman is to Homemaker? Debiasing Word Embeddings",
      source: "Tolga Bolukbasi, Kai-Wei Chang, James Zou, Venkatesh Saligrama & Adam Kalai, NeurIPS 2016 (arXiv:1607.06520)",
      url: "https://arxiv.org/abs/1607.06520",
      note: "Embeddings trained on Google News exhibit gender stereotypes; gender bias is captured by a direction in the space.",
    },
    {
      title: "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding",
      source: "Jacob Devlin, Ming-Wei Chang, Kenton Lee & Kristina Toutanova, arXiv:1810.04805",
      url: "https://arxiv.org/abs/1810.04805",
      note: "Contextual representations: pretrained word embeddings were standard, and BERT computes representations in context.",
    },
  ],

  next: [
    { pathSlug: "nlp-language-models", topicSlug: "sequence-models-attention", reason: "Models that read these vectors in order." },
    { pathSlug: "nlp-language-models", topicSlug: "nlp-evaluation-applications", reason: "Testing whether a model behaves well on the cases you care about." },
  ],

  teaching: {
    notes: [
      "Start with the good/bad neighbours: the surprise leads directly to the distributional hypothesis.",
      "Let students find their own failed analogies before showing the famous one fail.",
      "Discuss the he–she chart carefully: it measures text, not people, and the point is that models inherit it.",
    ],
    demo: "Load pretrained GloVe or word2vec vectors (for example with gensim’s downloader), repeat the lab’s neighbours and analogies, and compare: a much larger corpus gives different geometry.",
    discussion: [
      "If “good” and “bad” are neighbours, how does a sentiment model still tell them apart?",
      "Should embeddings be “debiased”? What could go wrong if they are, and if they are not?",
      "What does one vector for “bank” lose?",
    ],
    misconceptions: [
      "Embedding similarity equals synonymy.",
      "Analogies show that embeddings understand relations.",
      "A 2-D plot shows the true structure of the space.",
    ],
    challenge: {
      prompt: "Design a quick check that an embedding is fit for a medical-notes classifier, using only the vectors and a list of words.",
      answer: [
        { type: "p", text: "List word pairs that must be distinguished (“hypo-” and “hyper-” terms, drug names with different effects) and pairs that should be similar (synonyms, abbreviations), and inspect their cosines and nearest neighbours; check coverage of the domain vocabulary." },
        { type: "p", text: "Projecting terms onto demographic directions checks for associations that could bias decisions. None of this replaces measuring the classifier itself on held-out notes." },
      ],
    },
  },
};
