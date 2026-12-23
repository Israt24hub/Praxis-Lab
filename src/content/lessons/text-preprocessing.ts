import type { Lesson } from "../../types/content";

/*
 * Text preprocessing. Lab numbers come from Sentence Polarity (public/datasets/sentence-polarity.json)
 * through src/lib/text.ts and src/lib/text-classifier.ts; the stop list, tokeniser, Porter stemmer
 * and Unicode steps are checked against scikit-learn, NLTK and Python in tests/nlp.test.ts, and every
 * quoted number is asserted there. The code output was produced by running the script.
 */
export const textPreprocessing: Lesson = {
  id: "text-preprocessing",
  pathSlug: "nlp-language-models",
  topicSlug: "text-preprocessing",
  title: "Text preprocessing",
  summary:
    "Before a model sees text, someone decides which characters count as the same, where words begin and end, and which words to throw away. Each step can repair real problems — broken encodings, look-alike characters — or quietly delete meaning, such as the word “not”.",
  level: "intermediate",
  minutes: [45, 65],
  objectives: [
    "Repair **mis-decoded text** and apply **Unicode normalisation** (NFKC) with a clear idea of what it changes",
    "Choose between **lowercasing, stemming and stop-word removal** for a given model, and say what each one costs",
    "Measure the effect of a preprocessing step on **individual predictions**, not only on overall accuracy",
    "Apply exactly the **same preprocessing** at training and prediction time",
  ],
  prerequisites: [
    { label: "Train, validation and test sets", href: "/learn/ml-foundations/train-validation-test" },
    { label: "Regression and classification", href: "/learn/ml-foundations/regression-classification" },
    { label: "Basic Python strings" },
  ],

  intro: [
    {
      type: "p",
      text: "Text arrives as bytes. Turning it into something a model can learn from takes a chain of decisions: how to decode the bytes, which characters to treat as equal, how to split the text into words, and whether to change or remove some of those words. That chain is **preprocessing**, and it is part of the model whether or not anyone writes it down.",
    },
    {
      type: "p",
      text: "This path uses one dataset throughout: **Sentence Polarity**, 10,662 short movie-review sentences labelled positive or negative (5,331 each) by Pang and Lee. The labs split it once, 8,530 sentences for training and 2,132 for testing, and every number in the lessons is computed on that split in your browser.",
    },
  ],

  why: [
    {
      type: "p",
      text: "Real text is messier than it looks. 52 of the 10,662 sentences contain invisible control characters where a dash or quote should be, because the original Windows-1252 bytes were decoded as Latin-1. A model sees “—” and “U+0097” as unrelated symbols.",
    },
    {
      type: "p",
      text: "The opposite mistake is just as common: a standard step deletes information the task needs. scikit-learn’s English stop list, used by many tutorials, contains “not”, “no”, “never”, “very” and “too”. Removing those 318 words from the test sentences throws away 46.7% of all tokens. In the lab, overall accuracy barely changes — but 300 of the 2,132 test predictions flip.",
    },
  ],

  explanation: {
    beginner: [
      {
        type: "p",
        text: "**Characters.** Text is stored as numbers. If a file is read with the wrong table of numbers-to-characters (the wrong *encoding*), some characters come out wrong. Some characters also have look-alikes: the single character “ﬁ” and the two letters “fi”, or a full-width “Ｆ” and a normal “F”. **Normalisation** turns look-alikes into one standard form.",
      },
      {
        type: "p",
        text: "**Words.** **Tokenising** splits text into pieces, here words. **Lowercasing** makes “Film” and “film” the same word. **Stemming** cuts endings so that “acting” and “acted” both become “act”. **Stop-word removal** deletes very common words such as “the”, “is” and — depending on the list — “not”.",
      },
      {
        type: "p",
        text: "**Each step is a trade-off.** Merging forms helps a model that sees each word only a few times. But merging or deleting can also erase differences that matter: “US” and “us”, “not good” and “good”. Whether a step helps depends on the task and the model, so measure it.",
      },
      {
        type: "p",
        text: "**One pipeline, everywhere.** Whatever steps you choose, the text a model sees when it is used must go through exactly the same steps as the training text.",
      },
    ],
    technical: [
      {
        type: "p",
        text: "**Decoding.** Bytes become code points through an encoding (UTF-8 today; Windows-1252 and Latin-1 in older data). Mojibake is recoverable when the mistake is known: here `s.encode(\"latin-1\").decode(\"cp1252\")` maps U+0080–U+009F back to the punctuation Windows-1252 puts there (U+0097 → “—” U+2014). The lab applies that mapping directly.",
      },
      {
        type: "p",
        text: "**Unicode normalisation** (UAX #15) defines canonical equivalence (the same abstract character, e.g. a precomposed “é” vs “e” + combining accent) and compatibility equivalence (look-alikes with formatting differences: ligatures, full-width forms, superscripts). NFC/NFD apply canonical (de)composition; NFKC/NFKD also apply compatibility decomposition. NFKC is a common choice for text classification, but it is lossy: “x²” becomes “x2”. Stripping accents (NFD, then removing combining marks) is lossier still.",
      },
      {
        type: "p",
        text: "**Token-level steps.** Lowercasing and stemming reduce sparsity by mapping many surface forms to one feature; the Porter stemmer strips suffixes by rule in five steps, each removal depending on the form of the remaining stem (usually a measure of its length in syllables), and was designed to improve information retrieval, not as a linguistic exercise (it maps “general” and “generous” both to “gener”). Stop lists remove high-frequency function words; they are task-specific and differ widely between packages — Nothman et al. compared 52 popular lists and found surprising omissions and inclusions, and that a list must match the tokeniser it is used with.",
      },
      {
        type: "p",
        text: "**Evaluate steps like any other modelling choice:** on a validation split, comparing per-example predictions and slices (e.g. sentences with a negation), not only the aggregate. And put preprocessing inside the fitted pipeline so that training and inference cannot drift apart. Modern subword models (next lesson) usually need far less of this: they are trained on raw, lightly normalised text, and their tokenizer defines the normalisation.",
      },
    ],
  },

  analogy: {
    title: "Tidying a shared kitchen",
    blocks: [
      {
        type: "p",
        text: "Putting all the forks in one drawer (normalising) makes them easy to find. Throwing away everything small (stop-word removal) clears the counter fast — until you discover the small thing was the key to the cupboard. Good tidying depends on knowing what the kitchen will be used for.",
      },
      {
        type: "p",
        text: "Where the analogy fails: in a kitchen you can see what you threw away. A preprocessing step deletes information silently, so you only notice it by measuring.",
      },
    ],
  },

  workedExample: {
    title: "One sentence from the data, step by step",
    blocks: [
      { type: "p", text: "Test sentence from the dataset (its dash is the control character U+0097):" },
      { type: "p", text: "`it's not life-affirming ⟨U+0097⟩ its vulgar and mean , but i liked it .`" },
      {
        type: "table",
        caption: "What each step does to it",
        head: ["Step", "Result", "Tokens"],
        rows: [
          ["Raw words", "it's · not · life · affirming · its · vulgar · and · mean · but · i · liked · it", "12"],
          ["Repair Windows-1252", "The control character becomes “—” (punctuation, so no token changes here)", "12"],
          ["Remove stop words", "it's · life · affirming · vulgar · mean · liked", "6"],
          ["…but keep negations", "it's · not · life · affirming · vulgar · mean · liked", "7"],
          ["Porter stemming (after removal)", "it' · life · affirm · vulgar · mean · like", "6"],
        ],
      },
      {
        type: "p",
        text: "Removing stop words keeps 6 of 12 tokens and deletes “not” and “but” — the two words that carry this sentence’s twist — while “it’s” survives because the list has “it” and “its” but no contractions (the kind of mismatch between list and tokeniser Nothman et al. describe). Whether that matters to a bag-of-words classifier is an empirical question, which the lab answers on all 2,132 test sentences:",
      },
      {
        type: "table",
        caption: "TF-IDF logistic regression, same split, three token lists",
        head: ["Tokens", "Test accuracy", "Correct of 2,132"],
        rows: [
          ["Every word", "76.0%", "1,621"],
          ["Stop words removed (46.7% of tokens gone)", "76.3%", "1,627"],
          ["Stop words removed, negations kept", "76.7%", "1,635"],
        ],
      },
      {
        type: "p",
        text: "The averages differ by less than one point, which on 2,132 sentences is within noise. But 300 individual predictions changed between the first two rows: 153 became right and 147 became wrong. A single accuracy figure hides that churn, and a different dataset could tip it either way.",
      },
    ],
  },

  math: {
    blocks: [
      { type: "equation", expression: "NFKC(s) = compose( compatibility-decompose(s) )", meaning: "Unicode NFKC: decompose look-alikes and combined characters, then recompose canonically." },
      { type: "equation", expression: "removed share = Σ_d |{t ∈ d : t ∈ S}| / Σ_d |d|", meaning: "Fraction of all tokens in documents d that are in the stop list S." },
      { type: "equation", expression: "flip rate = (1/n) Σ_i 1[ŷ_i^A ≠ ŷ_i^B]", meaning: "How many predictions two pipelines A and B disagree on, whatever their accuracies." },
    ],
    notation: [
      { symbol: "s", meaning: "A string of Unicode code points" },
      { symbol: "d, |d|", meaning: "A document (sentence) and its number of tokens" },
      { symbol: "S", meaning: "The stop-word list" },
      { symbol: "ŷ_i^A", meaning: "Prediction for test sentence i from pipeline A" },
    ],
  },

  process: {
    title: "Designing a preprocessing pipeline",
    steps: [
      { title: "Look at raw examples", text: "Print a few hundred, and search for non-ASCII and control characters to find encoding problems." },
      { title: "Fix the bytes", text: "Decode with the right encoding, or repair a known mistake; then apply one Unicode normalisation form." },
      { title: "Tokenise consistently", text: "One tokeniser for training and inference; check what it does with apostrophes, hyphens and numbers." },
      { title: "Add reducing steps one at a time", text: "Lowercasing, stemming, stop-word removal: only if validation results (and per-example changes) justify them." },
      { title: "Check what a step deletes", text: "Read examples whose prediction flipped; inspect any stop list for words your task needs." },
      { title: "Freeze it in the pipeline", text: "Save the preprocessing with the model so new text is processed identically." },
    ],
  },

  interactive: {
    component: "preprocessing-lab",
    kind: "computation",
    intro:
      "Part 1 runs a cleaning pipeline on any text: switch each step on and off and watch characters and tokens change. Part 2 trains three TF-IDF classifiers on the 8,530 training sentences in your browser — every word, stop words removed, and stop words removed but negations kept — and compares them on the 2,132 test sentences.",
    tryThis: [
      "With the first preset, switch on “Repair Windows-1252 characters” and read the code-point table.",
      "Choose the second preset and switch on NFKC: what happens to “ﬁ” and “ＦＵＮ”? Then strip accents.",
      "Choose the negation preset and remove stop words. Which words survive? Then keep negations.",
      "Train the three classifiers. Compare the accuracies, then the number of flipped predictions.",
      "Read the flipped sentences in the table: are the new predictions better or worse?",
    ],
    expect: [
      { action: "Repair Windows-1252", result: "U+0097 becomes “—” (U+2014). 52 sentences in the data contain such characters." },
      { action: "NFKC on the second preset", result: "“ﬁ” becomes “fi”, “ＦＵＮ” becomes “FUN”; stripping accents turns “naïve café” into “naive cafe”." },
      { action: "Remove stop words on the negation preset", result: "“This is not a good film, and I would never watch it again.” keeps only good · film · watch; “not” and “never” go." },
      { action: "Train the three classifiers", result: "76.0%, 76.3% and 76.7%; 46.7% of test tokens are stop words." },
      { action: "Flipped predictions", result: "300 of 2,132 change between “every word” and “stop words removed”: 153 fixed, 147 broken." },
    ],
  },

  code: {
    label: "preprocess.py",
    language: "Python",
    source: `import unicodedata

from nltk.corpus import sentence_polarity
from nltk.stem import PorterStemmer
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split

# 1. Characters: repair a Windows-1252 dash that was decoded as Latin-1, then normalise.
broken = "it's not life-affirming \\x97 its vulgar and mean , but i liked it ."
fixed = broken.encode("latin-1").decode("cp1252")
print("U+%04X ->" % ord(broken[24]), fixed[24], "U+%04X" % ord(fixed[24]))
print(unicodedata.normalize("NFKC", "The \\ufb01lm is \\uff26\\uff35\\uff2e"))

# 2. Words: stems and the stop list.
stem = PorterStemmer()
print([stem.stem(w) for w in ["acting", "acted", "actor", "generous", "general", "university", "universe"]])
print(len(ENGLISH_STOP_WORDS), sorted(ENGLISH_STOP_WORDS & {"not", "no", "never", "nor", "cannot", "very", "too"}))

# 3. Does removing stop words help a sentiment classifier?
texts = [" ".join(s) for c in ("pos", "neg") for s in sentence_polarity.sents(categories=c)]
y = [1] * 5331 + [0] * 5331
tr_x, te_x, tr_y, te_y = train_test_split(texts, y, test_size=0.2, stratify=y, random_state=0)
preds = {}
for name, stop in [("all words", None), ("stop words removed", "english")]:
    vec = TfidfVectorizer(stop_words=stop)
    clf = LogisticRegression(max_iter=1000).fit(vec.fit_transform(tr_x), tr_y)
    preds[name] = clf.predict(vec.transform(te_x))
    print(f"{name}: {len(vec.vocabulary_)} features, test accuracy {(preds[name] == te_y).mean():.4f}")
changed = (preds["all words"] != preds["stop words removed"]).sum()
print(f"predictions that changed: {changed} of {len(te_y)}")`,
    walkthrough: [
      { lines: "10–12", text: "A real sentence from the data whose dash is U+0097. Re-encoding as Latin-1 and decoding as Windows-1252 restores “—”." },
      { lines: "13", text: "NFKC turns the ligature “ﬁ” and full-width letters into plain ones." },
      { lines: "16–17", text: "NLTK’s Porter stemmer. Note that “generous” and “general” end up as the same stem." },
      { lines: "18", text: "scikit-learn’s stop list: 318 words, including negations and intensifiers." },
      { lines: "21–23", text: "Sentence Polarity from NLTK (`nltk.download(\"sentence_polarity\")`), with a stratified 80/20 split." },
      { lines: "25–29", text: "The same TF-IDF + logistic regression twice, once with `stop_words=\"english\"`." },
      { lines: "30–31", text: "Count the test sentences whose prediction changed." },
    ],
    shapes: [
      { name: "texts", shape: "10,662 strings", meaning: "All sentences, positives first" },
      { name: "vec.fit_transform(tr_x)", shape: "(8,529, 16,562)", meaning: "Sparse TF-IDF matrix for the training sentences" },
      { name: "preds[name]", shape: "(2,133,)", meaning: "Predicted labels for the test sentences" },
    ],
    output: {
      label: "Output",
      text: `U+0097 -> — U+2014
The film is FUN
['act', 'act', 'actor', 'gener', 'gener', 'univers', 'univers']
318 ['cannot', 'never', 'no', 'nor', 'not', 'too', 'very']
all words: 16562 features, test accuracy 0.7478
stop words removed: 16278 features, test accuracy 0.7445
predictions that changed: 345 of 2133`,
      note: "Produced by running the script with scikit-learn and NLTK. The split, the tokeniser (scikit-learn’s default ignores one-letter words) and the solver differ from the lab’s, so the accuracies do too (74.8% here, 76.0% in the lab) — but the pattern is the same: stop-word removal moves accuracy by a fraction of a point and flips hundreds of predictions.",
    },
  },

  useCases: [
    {
      title: "Cleaning scraped or legacy text",
      text: "Web pages, PDFs and old databases mix encodings; repairing and normalising characters avoids duplicate features and broken search.",
    },
    {
      title: "Search and retrieval",
      text: "Stemming and case-folding let a query for “running shoes” match “run” and “Shoe”; this is what the Porter stemmer was built for.",
    },
    {
      title: "Small-data text classification",
      text: "With little training data, merging word forms can help a bag-of-words model; with pretrained subword models, heavy preprocessing usually hurts.",
    },
  ],

  mistakes: [
    {
      kind: "mistake",
      title: "Using a stop list without reading it",
      text: "Many lists remove negations and intensifiers that sentiment, intent and medical tasks depend on. Read the list and check it against your task.",
    },
    {
      kind: "mistake",
      title: "Preprocessing training and live text differently",
      text: "A model trained on lowercased, stemmed text and fed raw text at prediction time sees many unknown features. Keep preprocessing inside the saved pipeline.",
    },
    {
      kind: "misconception",
      title: "“Accuracy didn’t change, so the step is harmless”",
      text: "The lab’s three pipelines agree on accuracy within a point but disagree on hundreds of sentences. Compare predictions, not just averages.",
    },
    {
      kind: "mistake",
      title: "Normalising away meaning",
      text: "Lowercasing merges “US” and “us”; NFKC turns “x²” into “x2”; accent stripping merges distinct words. Apply only what the task tolerates.",
    },
    {
      kind: "limitation",
      title: "Rules are language- and domain-specific",
      text: "The Porter stemmer and these stop lists are for English; even within English, social-media text, code and medical notes need different choices.",
    },
  ],

  exercise: {
    prompt: [
      { type: "p", text: "A support team wants to route English customer messages into “complaint” and “not a complaint”. A colleague proposes this pipeline: lowercase, remove scikit-learn’s stop words, Porter-stem." },
      {
        type: "list",
        ordered: true,
        items: [
          "Apply the pipeline by hand to “I can’t log in and nobody has replied.” and to “I CAN log in now, thanks!” What is lost?",
          "Name two words on a standard stop list that this task probably needs.",
          "Describe how you would decide, with data, whether stop-word removal should stay.",
          "Some messages contain “Ã©” where “é” should be. What happened, and where in the pipeline should it be fixed?",
        ],
      },
    ],
    hints: [
      "Check “can”, “nobody”, “not”, “now” against the stop list.",
      "Think about what turns a neutral sentence into a complaint.",
      "Compare predictions on a validation set, and look at the ones that change.",
      "UTF-8 bytes read as Latin-1.",
    ],
    solution: [
      {
        type: "p",
        text: "With a tokeniser that splits “can’t” into “can” and “t”, the first message keeps roughly **log · repli** (“can”, “nobody”, “has” and “and” are all on the list; “replied” stems to “repli”) and the second keeps **log · thank**. The negation and the “nobody replied” that make the first a complaint are gone.",
      },
      { type: "p", text: "Negations and quantifiers such as **not**, **nobody**/**no**, **never**, **cannot** — and words like “can” versus “can’t” that the tokeniser may split." },
      {
        type: "p",
        text: "Train the same model with and without the step on the same training split; compare validation accuracy **and** per-class recall, count flipped predictions, read a sample of them, and check slices such as messages containing a negation.",
      },
      { type: "p", text: "UTF-8 text was decoded as Latin-1 or Windows-1252 (“é” is two bytes in UTF-8). Fix it at the very start, by decoding correctly (or repairing with `encode(\"latin-1\").decode(\"utf-8\")`), before any other step." },
    ],
  },

  quiz: [
    {
      question: "What does Unicode NFKC normalisation do that NFC does not?",
      options: [
        "Lowercases text",
        "Also replaces compatibility characters, such as ligatures and full-width letters, with their standard forms",
        "Removes accents",
        "Fixes text decoded with the wrong encoding",
      ],
      answer: 1,
      explanation: "NFKC applies compatibility decomposition before composing: “ﬁ” → “fi”, “Ｆ” → “F”. It does not lowercase, strip accents or repair encodings.",
    },
    {
      question: "In the lab, removing stop words changes test accuracy by less than a point. What else happens?",
      options: [
        "Nothing else",
        "300 of 2,132 predictions change, some for the better and some for the worse",
        "Training fails",
        "The vocabulary doubles",
      ],
      answer: 1,
      explanation: "153 predictions are fixed and 147 broken: the average hides real changes in behaviour.",
    },
    {
      question: "Why do the Porter stemmer’s stems such as “gener” look strange?",
      options: [
        "The algorithm is broken",
        "It was designed to conflate words for information retrieval, not to produce dictionary words",
        "It only works on verbs",
        "It needs a dictionary that was missing",
      ],
      answer: 1,
      explanation: "Porter stated the aim was to improve retrieval performance, not to do linguistics; stems need only be consistent.",
    },
    {
      question: "A sentence contains U+0097 where a long dash should be. What is the most likely cause?",
      options: [
        "The author typed a control character",
        "Windows-1252 bytes were decoded as Latin-1",
        "NFKC normalisation",
        "Lowercasing",
      ],
      answer: 1,
      explanation: "Byte 0x97 is “—” in Windows-1252 but the invisible control character U+0097 in Latin-1.",
    },
    {
      question: "Which practice best prevents a mismatch between training and prediction?",
      options: [
        "Preprocessing the test set by hand",
        "Saving the preprocessing steps inside the fitted pipeline with the model",
        "Using more stop words",
        "Lowercasing only the training data",
      ],
      answer: 1,
      explanation: "One saved pipeline guarantees that new text is transformed exactly as the training text was.",
    },
  ],

  glossary: [
    { term: "Encoding", definition: "A table mapping bytes to characters, such as UTF-8 or Windows-1252." },
    { term: "Mojibake", definition: "Garbled text caused by decoding bytes with the wrong encoding." },
    { term: "Code point", definition: "The number Unicode assigns to a character, written U+XXXX." },
    { term: "Unicode normalisation", definition: "Converting equivalent character sequences to one standard form (NFC, NFD, NFKC, NFKD)." },
    { term: "Tokenisation", definition: "Splitting text into units (here, words) that become model features." },
    { term: "Stemming", definition: "Cutting word endings by rule so that related forms share a stem." },
    { term: "Stop words", definition: "Very common words removed before modelling; the list is a choice, not a fact." },
    { term: "Flip rate", definition: "The fraction of examples on which two models or pipelines disagree." },
  ],

  references: [
    {
      title: "Seeing stars: Exploiting class relationships for sentiment categorization with respect to rating scales",
      source: "Bo Pang & Lillian Lee, Proceedings of the ACL 2005; data: Sentence Polarity Dataset v1.0",
      url: "https://www.cs.cornell.edu/people/pabo/movie-review-data/",
      note: "The 5,331 positive and 5,331 negative movie-review sentences used throughout this path.",
    },
    {
      title: "Unicode Standard Annex #15: Unicode Normalization Forms",
      source: "The Unicode Consortium",
      url: "https://unicode.org/reports/tr15/",
      note: "Defines canonical and compatibility equivalence and the four normalisation forms.",
    },
    {
      title: "An algorithm for suffix stripping",
      source: "M. F. Porter, Program 14(3):130–137, 1980; maintained at tartarus.org",
      url: "https://tartarus.org/martin/PorterStemmer/",
      note: "The Porter stemmer; the author’s page lists the definitive implementations.",
    },
    {
      title: "Stop Word Lists in Free Open-source Software Packages",
      source: "Joel Nothman, Hanmin Qin & Roman Yurchak, NLP-OSS workshop 2018",
      url: "https://aclanthology.org/W18-2502/",
      note: "52 English stop lists compared; surprising omissions and inclusions, and mismatches with tokenisers, motivated by scikit-learn’s list.",
    },
    {
      title: "Feature extraction — Using stop words",
      source: "scikit-learn user guide",
      url: "https://scikit-learn.org/stable/modules/feature_extraction.html",
      note: "Warns that the built-in English list has known issues and is not a one-size-fits-all solution.",
    },
  ],

  next: [
    { pathSlug: "nlp-language-models", topicSlug: "tokenization", reason: "Subword tokenizers that make most of these steps unnecessary." },
    { pathSlug: "nlp-language-models", topicSlug: "word-sentence-representations", reason: "The bag-of-words classifier used in this lab, in detail." },
    { pathSlug: "nlp-language-models", topicSlug: "nlp-evaluation-applications", reason: "Slices, per-class scores and other ways to look past accuracy." },
  ],

  teaching: {
    notes: [
      "Start with the mojibake sentence from the data: students rarely believe encoding problems are common until they see one.",
      "Have students predict whether stop-word removal will help before running part 2, then discuss the flipped predictions.",
      "Stress that the result is specific to this dataset and model; the method of checking is what transfers.",
    ],
    demo: "Load a CSV saved in Windows-1252 with pandas’ default UTF-8 (it fails or garbles), fix it with the right encoding, then show NFKC on a few look-alike strings.",
    discussion: [
      "Should a hate-speech filter lowercase its input? What about a model reading legal contracts?",
      "If two pipelines have the same accuracy but disagree on 14% of sentences, which would you ship, and how would you decide?",
      "What preprocessing would you apply to source code, or to chat messages full of emoji?",
    ],
    misconceptions: [
      "Preprocessing is a neutral clean-up step with no effect on what a model can learn.",
      "Stop words carry no meaning.",
      "Stems are meant to be real words.",
    ],
    challenge: {
      prompt:
        "Design a test that shows whether a sentiment model handles negation, without relying on the test set happening to contain enough negated sentences.",
      answer: [
        { type: "p", text: "Write minimal pairs: sentences that differ only by a negation (“the plot is good” / “the plot is not good”), across many adjectives and positions, and check that the predicted sentiment flips." },
        { type: "p", text: "Counting the fraction of pairs that flip correctly measures the capability directly; this is the idea behind behavioural testing such as CheckList, covered in the evaluation lesson." },
      ],
    },
  },
};
