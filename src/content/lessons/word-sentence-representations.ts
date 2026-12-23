import type { Lesson } from "../../types/content";

/*
 * Word and sentence representations. Lab numbers come from Sentence Polarity through
 * src/lib/bow.ts (checked against scikit-learn's vectorizers and a PyTorch Adam reference) and
 * src/lib/text-classifier.ts; every quoted number is asserted in tests/nlp.test.ts. The code output
 * was produced by running the script with scikit-learn.
 */
export const wordSentenceRepresentations: Lesson = {
  id: "word-sentence-representations",
  pathSlug: "nlp-language-models",
  topicSlug: "word-sentence-representations",
  title: "Word and sentence representations",
  summary:
    "The simplest way to turn a sentence into numbers is to count its words. Bag-of-words and TF-IDF vectors with a linear classifier are fast, transparent and hard to beat on small datasets — and they cannot see word order, so “not good, bad” and “not bad, good” look identical.",
  level: "intermediate",
  minutes: [50, 70],
  objectives: [
    "Build **count, presence and TF-IDF** vectors for a set of sentences and read the document–term matrix",
    "Train a **logistic-regression baseline** on them and interpret its strongest features",
    "Judge whether a difference between models is **larger than the noise** of the test set",
    "Explain what bag-of-words **cannot represent**, and what n-grams add",
  ],
  prerequisites: [
    { label: "Vocabulary and token IDs", href: "/learn/nlp-language-models/vocabulary-token-ids" },
    { label: "Regression and classification", href: "/learn/ml-foundations/regression-classification" },
    { label: "Regularization and diagnostics", href: "/learn/deep-learning/regularization-diagnostics" },
  ],

  intro: [
    {
      type: "p",
      text: "A **bag of words** represents a sentence by which vocabulary words it contains and how often, ignoring their order. Stacking those vectors gives a **document–term matrix**: one row per sentence, one column per word, almost all zeros.",
    },
    {
      type: "p",
      text: "**TF-IDF** reweights the counts so that words appearing in nearly every sentence (“the”, “film”) count for less and rarer, more distinctive words count for more. A linear classifier on these vectors learns one weight per word — a model you can read.",
    },
  ],

  why: [
    {
      type: "p",
      text: "Always train this baseline first. On Sentence Polarity, logistic regression on unigram TF-IDF vectors gets 76.0% of the 2,132 test sentences right, and on raw counts 77.4%, in about a second in your browser. Later lessons’ neural readers — an RNN at 63.0% and an LSTM at 69.6% — do worse on this small dataset. Without the baseline you would not know.",
    },
    {
      type: "p",
      text: "Knowing a model’s blind spots matters as much as its score. Because order is discarded, “the film is not good , it is bad” and “the film is not bad , it is good” get exactly the same vector and exactly the same score.",
    },
  ],

  explanation: {
    beginner: [
      {
        type: "p",
        text: "**Counting.** Give every word in the vocabulary a column. A sentence becomes a row of numbers: how many times each word appears. “a good film with a good cast” has a 2 under “a”, a 2 under “good”, a 1 under “film”, “with” and “cast”, and 0 elsewhere.",
      },
      {
        type: "p",
        text: "**TF-IDF.** Multiply each count by a weight that is large for words found in few sentences and small for words found in almost all of them, then scale the row to length 1. Common words fade; distinctive words stand out.",
      },
      {
        type: "p",
        text: "**A linear classifier.** Logistic regression learns one number per word: positive for words that suggest a positive review, negative for the opposite. A sentence’s score is the sum of its words’ numbers (times their weights). You can list the most positive and most negative words to see what the model learned.",
      },
      {
        type: "p",
        text: "**What it cannot see.** Order and context. “not” gets one number of its own, whatever it negates. Adding **word pairs** (bigrams such as “not good”) as extra columns recovers a little order.",
      },
    ],
    technical: [
      {
        type: "p",
        text: "**Vectors.** With term frequency tf(t, d) and document frequency df(t) over n training documents, scikit-learn’s default smoothed IDF is idf(t) = ln((1 + n)/(1 + df(t))) + 1, and each row of tf·idf is L2-normalised. The lab reproduces scikit-learn’s `TfidfVectorizer` exactly (tests compare every value). Presence (“binary”) features replace counts with 0/1. n-gram features add contiguous word sequences, usually with a minimum document frequency to keep the matrix manageable.",
      },
      {
        type: "p",
        text: "**Classifier.** Logistic regression minimises mean log loss plus an L2 penalty (λ/2)‖w‖². The lab trains it with 200 full-batch Adam steps from zero, λ = 10⁻⁴ chosen on a validation split cut from the training sentences (never on the test set). Without the penalty every model fits the training set perfectly and tests worse (72.7% for TF-IDF).",
      },
      {
        type: "p",
        text: "**Is a difference real?** For accuracy p on n test items, the standard error is √(p(1 − p)/n): about 0.9 points at p ≈ 0.76, n = 2,132. The lab’s four variants span 76.0–77.4%, so their ranking is not reliable evidence; a paired test on the same sentences, or repeated splits, would be needed to separate them.",
      },
      {
        type: "p",
        text: "**Limits.** Bag-of-words vectors are sparse, high-dimensional and treat every word as unrelated to every other (“great” and “excellent” share nothing); they cannot represent order, scope of negation or long-range structure. Dense embeddings (next lesson) address the first problem; sequence models and attention the second.",
      },
    ],
  },

  analogy: {
    title: "A shopping receipt",
    blocks: [
      {
        type: "p",
        text: "A receipt lists what was bought and how many, not the order things went into the basket. From it you can guess a lot — a receipt full of nappies says “new parent” — and a simple score over items works surprisingly well. TF-IDF is like paying more attention to unusual items than to bread and milk.",
      },
      {
        type: "p",
        text: "Where the analogy fails: for a shop, order truly does not matter. In language it often does — “dog bites man” and “man bites dog” have the same receipt.",
      },
    ],
  },

  workedExample: {
    title: "Four sentences, one matrix",
    blocks: [
      { type: "p", text: "Invented sentences: “a good film”, “a good film with a good cast”, “not a good film”, “a bad film”. Columns in alphabetical order:" },
      {
        type: "table",
        caption: "Counts",
        head: ["Sentence", "a", "bad", "cast", "film", "good", "not", "with"],
        rows: [
          ["a good film", "1", "0", "0", "1", "1", "0", "0"],
          ["a good film with a good cast", "2", "0", "1", "1", "2", "0", "1"],
          ["not a good film", "1", "0", "0", "1", "1", "1", "0"],
          ["a bad film", "1", "1", "0", "1", "0", "0", "0"],
        ],
      },
      {
        type: "p",
        text: "“a” and “film” are in all four sentences, so their IDF is the minimum, ln(5/5) + 1 = 1; “not”, “bad”, “cast” and “with” each appear once, so theirs is ln(5/2) + 1 ≈ 1.92. After weighting and normalising, the row for “not a good film” is (0.37, 0, 0, 0.37, 0.46, 0.72, 0): “not” is now its largest entry.",
      },
      {
        type: "p",
        text: "Cosine similarity between “a good film” and “not a good film” is 0.87 with counts and 0.70 with TF-IDF: similar vectors for opposite meanings.",
      },
      {
        type: "p",
        text: "On the real data, the TF-IDF model’s strongest positive weights are **and**, performances, enjoyable, funny, still; its strongest negative are **too**, bad, dull, script, worst. Two stop words lead the lists: “and” tends to join praise (“funny and moving”), “too” tends to criticise (“too long”).",
      },
    ],
  },

  math: {
    blocks: [
      { type: "equation", expression: "idf(t) = ln( (1 + n) / (1 + df(t)) ) + 1", meaning: "Smoothed inverse document frequency (scikit-learn’s default)." },
      { type: "equation", expression: "x_d = tf(·, d) ⊙ idf / ‖ tf(·, d) ⊙ idf ‖₂", meaning: "A document’s TF-IDF vector, L2-normalised." },
      { type: "equation", expression: "P(positive | d) = σ(w · x_d + b),   loss = mean log loss + (λ/2) ‖w‖²", meaning: "Logistic regression with an L2 penalty." },
      { type: "equation", expression: "SE(accuracy) = √( p(1 − p) / n )", meaning: "Standard error of an accuracy p measured on n test items." },
    ],
    notation: [
      { symbol: "tf(t, d)", meaning: "Count of term t in document d" },
      { symbol: "df(t), n", meaning: "Number of training documents containing t; number of training documents" },
      { symbol: "w, b", meaning: "One weight per vocabulary term, and a bias" },
      { symbol: "λ", meaning: "L2 penalty strength (10⁻⁴ in the lab)" },
    ],
  },

  process: {
    title: "Building a text-classification baseline",
    steps: [
      { title: "Fix the split", text: "Train, validation and test; the vectorizer is fitted on training text only." },
      { title: "Vectorize", text: "Counts, presence or TF-IDF; try unigrams first, then add bigrams with a minimum frequency." },
      { title: "Fit a regularised linear model", text: "Logistic regression or a linear SVM; tune the penalty on the validation split." },
      { title: "Report with uncertainty", text: "Accuracy with its standard error or a confidence interval; per-class scores." },
      { title: "Read the weights and errors", text: "Top features per class, and misclassified examples — they show shortcuts and label noise." },
      { title: "Keep it as the bar to beat", text: "Any more complex model must beat this baseline on the same split by more than the noise." },
    ],
  },

  interactive: {
    component: "bow-lab",
    kind: "computation",
    intro:
      "Part 1 shows four invented sentences as a document–term matrix in counts, presence or TF-IDF. Part 2 trains logistic regression on the 8,530 training sentences in your browser with the features you choose, tests it on the 2,132 test sentences, lists its strongest features, and scores two sentences that contain the same words in a different order.",
    tryThis: [
      "In part 1, switch between Counts, Present or not and TF-IDF. Which column changes most?",
      "Train with TF-IDF, then with Counts and with Present or not. Compare with the standard error.",
      "Read the ten strongest positive and negative features. Which surprise you?",
      "Score the two word-order sentences, then train TF-IDF + word pairs and score them again.",
    ],
    expect: [
      { action: "TF-IDF in part 1", result: "“a” and “film” shrink; “not” becomes the largest entry of “not a good film”. Cosine between “a good film” and “not a good film”: 0.87 with counts, 0.70 with TF-IDF." },
      { action: "Three unigram models", result: "TF-IDF 76.0%, counts 77.4%, presence 77.1% — within about 1.5 points, near the noise level." },
      { action: "Strongest features (TF-IDF)", result: "Positive: and, performances, enjoyable, funny, still. Negative: too, bad, dull, script, worst." },
      { action: "Word order, unigrams", result: "Both sentences score exactly −0.713: identical bags of words." },
      { action: "Word order, with word pairs (76.4%)", result: "The scores now differ (−0.412 and −0.517) — but both are still negative." },
    ],
  },

  code: {
    label: "bow_baseline.py",
    language: "Python",
    source: `import numpy as np
from nltk.corpus import sentence_polarity
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split

docs = ["a good film", "a good film with a good cast", "not a good film", "a bad film"]
vec = TfidfVectorizer()
X = vec.fit_transform(docs)
print(vec.get_feature_names_out())
print(np.round(X.toarray(), 2))

texts = [" ".join(s) for c in ("pos", "neg") for s in sentence_polarity.sents(categories=c)]
y = np.array([1] * 5331 + [0] * 5331)
tr_x, te_x, tr_y, te_y = train_test_split(texts, y, test_size=0.2, stratify=y, random_state=0)
for name, v in [("counts", CountVectorizer()), ("tf-idf", TfidfVectorizer()), ("tf-idf + bigrams", TfidfVectorizer(ngram_range=(1, 2), min_df=2))]:
    clf = LogisticRegression(max_iter=1000).fit(v.fit_transform(tr_x), tr_y)
    print(f"{name:17s} {len(v.vocabulary_):6d} features  test accuracy {clf.score(v.transform(te_x), te_y):.4f}")

terms = v.get_feature_names_out()
order = np.argsort(clf.coef_[0])
print("most negative:", list(terms[order[:6]]))
print("most positive:", list(terms[order[-6:][::-1]]))
uni = TfidfVectorizer().fit(tr_x)
a, b = uni.transform(["the film is not good , it is bad", "the film is not bad , it is good"]).toarray()
print("same unigram vector:", np.allclose(a, b))`,
    walkthrough: [
      { lines: "7–11", text: "The four sentences as a TF-IDF matrix. scikit-learn’s default tokenizer ignores one-letter words, so “a” is not a column here." },
      { lines: "13–15", text: "Sentence Polarity from NLTK with a stratified 80/20 split." },
      { lines: "16–18", text: "Three vectorizers, each followed by logistic regression (scikit-learn’s default L2 penalty, C = 1)." },
      { lines: "20–23", text: "The strongest negative and positive features of the last model (TF-IDF with bigrams)." },
      { lines: "24–26", text: "Two sentences with the same words in a different order get identical unigram vectors." },
    ],
    shapes: [
      { name: "X", shape: "(4, 6)", meaning: "TF-IDF matrix of the four sentences" },
      { name: "v.fit_transform(tr_x)", shape: "(8,529, 16,562) for unigrams", meaning: "Sparse document–term matrix" },
      { name: "clf.coef_", shape: "(1, number of features)", meaning: "One weight per word or word pair" },
    ],
    output: {
      label: "Output",
      text: `['bad' 'cast' 'film' 'good' 'not' 'with']
[[0.   0.   0.63 0.77 0.   0.  ]
 [0.   0.51 0.26 0.65 0.   0.51]
 [0.   0.   0.4  0.49 0.77 0.  ]
 [0.89 0.   0.46 0.   0.   0.  ]]
counts             16562 features  test accuracy 0.7539
tf-idf             16562 features  test accuracy 0.7478
tf-idf + bigrams   24095 features  test accuracy 0.7534
most negative: ['too', 'bad', 'dull', 'only', 'boring', 'mess']
most positive: ['and', 'performances', 'fun', 'still', 'cinema', 'with']
same unigram vector: True`,
      note: "Produced by running the script with scikit-learn. The tokenizer, split and solver differ from the lab’s, so accuracies differ (74.8–75.4% here, 76.0–77.4% in the lab); in both, the variants are within about one point of each other, and the same words lead the weight lists.",
    },
  },

  useCases: [
    {
      title: "First model for any text classification",
      text: "Spam, topic, intent, sentiment: a TF-IDF linear model takes minutes to build and sets the bar for anything fancier.",
    },
    {
      title: "Search and similarity",
      text: "TF-IDF vectors with cosine similarity remain a strong, explainable baseline for finding related documents.",
    },
    {
      title: "Auditing a dataset",
      text: "The top-weighted features reveal shortcuts and artefacts in the labels — for example a source name that gives the label away.",
    },
  ],

  mistakes: [
    {
      kind: "mistake",
      title: "Fitting the vectorizer on all the data",
      text: "Vocabulary and IDF must come from the training split; fitting on test text leaks information.",
    },
    {
      kind: "mistake",
      title: "Skipping the baseline",
      text: "Without it, a neural model at 70% looks good; here it would be worse than a one-second linear model.",
    },
    {
      kind: "mistake",
      title: "Declaring a winner by one point",
      text: "On 2,132 test sentences the standard error is about 0.9 points. Use intervals, paired comparisons or repeated splits.",
    },
    {
      kind: "misconception",
      title: "“TF-IDF understands which words are important”",
      text: "It knows which words are rare in the training set. Rare is not the same as meaningful, and common words like “and” or “too” can be the strongest signals.",
    },
    {
      kind: "limitation",
      title: "No order, no similarity between words",
      text: "Sentences with the same words in another order are identical; “great” and “excellent” are as unrelated as “great” and “table”.",
    },
  ],

  exercise: {
    prompt: [
      { type: "p", text: "Three training documents: d1 = “good fun”, d2 = “good grief”, d3 = “no fun”." },
      {
        type: "list",
        ordered: true,
        items: [
          "Write the count matrix (columns alphabetical).",
          "Compute idf for each term with the smoothed formula.",
          "Compute the unnormalised TF-IDF vector of d1, then normalise it.",
          "A model scores 77.4% and another 76.0% on 2,132 test sentences. Is the first clearly better? Explain using the standard error.",
        ],
      },
    ],
    hints: ["Terms: fun, good, grief, no.", "n = 3; df(fun) = 2.", "Divide by the vector’s length.", "√(0.76 × 0.24 / 2132)."],
    solution: [
      { type: "p", text: "Columns fun, good, grief, no: d1 = (1, 1, 0, 0), d2 = (0, 1, 1, 0), d3 = (1, 0, 0, 1)." },
      { type: "p", text: "idf(fun) = idf(good) = ln(4/3) + 1 ≈ **1.288**; idf(grief) = idf(no) = ln(4/2) + 1 ≈ **1.693**." },
      { type: "p", text: "d1 unnormalised = (1.288, 1.288, 0, 0); length 1.822; normalised = **(0.707, 0.707, 0, 0)**." },
      {
        type: "p",
        text: "The standard error of each accuracy is about 0.9 points, so a 1.4-point gap is roughly 1.5 standard errors of one measurement — suggestive, not clear. Because both models are scored on the same sentences, a paired test (counting sentences where only one is right) is the right check; repeated splits also help.",
      },
    ],
  },

  quiz: [
    {
      question: "What does a bag-of-words vector of a sentence record?",
      options: ["The order of the words", "How often each vocabulary word occurs", "The meaning of each word", "The sentence length only"],
      answer: 1,
      explanation: "Counts (or presence) per vocabulary word, with order discarded.",
    },
    {
      question: "Why does TF-IDF give “film” a small weight in movie reviews?",
      options: ["It is a short word", "It appears in many documents, so its inverse document frequency is low", "It is a stop word", "It is negative"],
      answer: 1,
      explanation: "IDF falls as document frequency rises.",
    },
    {
      question: "In the lab, “the film is not good , it is bad” and “the film is not bad , it is good” get the same unigram score. Why?",
      options: ["The model is broken", "They contain exactly the same words, so their bag-of-words vectors are identical", "TF-IDF ignores negative words", "The sentences are too short"],
      answer: 1,
      explanation: "Without order, the two sentences are the same bag.",
    },
    {
      question: "Two models score 76.0% and 77.4% on 2,132 test sentences. What should you conclude?",
      options: [
        "The second is definitely better",
        "The difference is about 1.5 standard errors of one accuracy; a paired test or more data is needed",
        "Both are useless",
        "The first is better because TF-IDF is more advanced",
      ],
      answer: 1,
      explanation: "SE ≈ √(0.76·0.24/2132) ≈ 0.009.",
    },
    {
      question: "What does adding bigram features do?",
      options: [
        "Gives the model some local word order, such as “not good”",
        "Removes stop words",
        "Makes vectors dense",
        "Guarantees higher accuracy",
      ],
      answer: 0,
      explanation: "Word pairs capture short phrases; in the lab they change the word-order scores but not their sign, and accuracy stays within noise.",
    },
  ],

  glossary: [
    { term: "Bag of words", definition: "A representation of text by word counts, ignoring order." },
    { term: "Document–term matrix", definition: "Rows are documents, columns are vocabulary terms, entries are counts or weights." },
    { term: "TF-IDF", definition: "Term frequency times inverse document frequency, usually L2-normalised per document." },
    { term: "n-gram", definition: "A sequence of n consecutive tokens; bigrams are pairs." },
    { term: "Sparse vector", definition: "A vector that is almost all zeros, stored as the positions and values of its non-zeros." },
    { term: "Baseline", definition: "A simple, well-understood model that more complex ones must beat." },
    { term: "Standard error", definition: "The typical size of the error in an estimate, here of accuracy on a finite test set." },
  ],

  references: [
    {
      title: "Feature extraction: Text feature extraction (Tf–idf term weighting)",
      source: "scikit-learn user guide",
      url: "https://scikit-learn.org/stable/modules/feature_extraction.html",
      note: "The smoothed IDF formula and L2 normalisation used by TfidfVectorizer, which the lab reproduces.",
    },
    {
      title: "Seeing stars: Exploiting class relationships for sentiment categorization with respect to rating scales",
      source: "Bo Pang & Lillian Lee, ACL 2005; Sentence Polarity Dataset v1.0",
      url: "https://www.cs.cornell.edu/people/pabo/movie-review-data/",
      note: "The 10,662 labelled sentences.",
    },
    {
      title: "Distributed Representations of Words and Phrases and their Compositionality",
      source: "Tomas Mikolov, Ilya Sutskever, Kai Chen, Greg Corrado & Jeffrey Dean, NeurIPS 2013 (arXiv:1310.4546)",
      url: "https://arxiv.org/abs/1310.4546",
      note: "Notes the indifference of word representations to word order and their inability to represent idiomatic phrases — limits shared by bag-of-words.",
    },
  ],

  next: [
    { pathSlug: "nlp-language-models", topicSlug: "embeddings", reason: "Dense vectors in which similar words are close." },
    { pathSlug: "nlp-language-models", topicSlug: "sequence-models-attention", reason: "Models that read words in order." },
    { pathSlug: "ml-foundations", topicSlug: "metrics-cross-validation", reason: "Repeated splits and more careful comparisons." },
  ],

  teaching: {
    notes: [
      "Compute the four-sentence TF-IDF matrix by hand first; then the lab’s numbers are familiar.",
      "Ask students to predict the strongest positive word before revealing “and”.",
      "Use the word-order pair to motivate the rest of the path.",
    ],
    demo: "Build a scikit-learn `Pipeline(TfidfVectorizer(), LogisticRegression())`, fit it, then print the top features with `get_feature_names_out()` and `coef_`.",
    discussion: [
      "If a baseline already gets 76%, how much better must a neural model be to justify its cost?",
      "Why might “and” be a strong positive signal in movie reviews? Would that transfer to product reviews?",
      "What kinds of tasks would bag-of-words handle badly no matter how much data you had?",
    ],
    misconceptions: [
      "TF-IDF identifies the meaningful words.",
      "Higher accuracy by one point means a better model.",
      "Linear models cannot be competitive with neural ones.",
    ],
    challenge: {
      prompt: "Design a feature that would let a linear model tell “not bad , it is good” from “not good , it is bad”, and say what it costs.",
      answer: [
        { type: "p", text: "Mark negation scope: prefix words after a negation up to the next punctuation with “NOT_” (“not bad ,” → NOT_bad). The model can then give NOT_bad a positive weight." },
        { type: "p", text: "Cost: the vocabulary grows, each NOT_ feature is rarer and harder to learn, and the scope rule is a heuristic that fails on longer constructions." },
      ],
    },
  },
};
