import type { Lesson } from "../../types/content";

/*
 * NLP evaluation and practical applications. Classification numbers come from the TF-IDF classifier
 * of src/lib/text-classifier.ts on Sentence Polarity and Hu & Liu's product reviews; per-class
 * scores, BLEU and ROUGE in src/lib/nlp-metrics.ts match scikit-learn, sacrebleu and rouge-score
 * (tests/nlp.test.ts), where every quoted number is asserted. The code output was produced by
 * running the script.
 */
export const nlpEvaluationApplications: Lesson = {
  id: "nlp-evaluation-applications",
  pathSlug: "nlp-language-models",
  topicSlug: "nlp-evaluation-applications",
  title: "NLP evaluation and practical applications",
  summary:
    "A single accuracy figure says little about how a text model will behave. Per-class precision and recall, a chosen threshold, slices of the data and a test on the domain where it will be used tell you much more. For generated text, BLEU and ROUGE count shared words — and cannot tell a faithful paraphrase from a sentence that says the opposite.",
  level: "intermediate",
  minutes: [55, 75],
  objectives: [
    "Read a **confusion matrix** and compute **precision, recall and F1** per class, and their macro average",
    "Choose a **decision threshold** for the cost of each kind of error",
    "Evaluate on **slices** and on a **new domain**, and explain why scores drop",
    "Compute and critique **BLEU** and **ROUGE** for generated text",
  ],
  prerequisites: [
    { label: "Word and sentence representations", href: "/learn/nlp-language-models/word-sentence-representations" },
    { label: "Metrics and cross-validation", href: "/learn/ml-foundations/metrics-cross-validation" },
  ],

  intro: [
    {
      type: "p",
      text: "This lesson takes the TF-IDF sentiment classifier from earlier in the path (76.0% test accuracy) and examines it the way you would before using it for anything real: which errors it makes, how a threshold trades them, where it is weak, and what happens on text from somewhere else.",
    },
    {
      type: "p",
      text: "Many NLP systems generate text instead — translations, summaries, answers. Their outputs are compared with human-written references using overlap metrics such as **BLEU** and **ROUGE**. The second half of the lab scores six sentences against one reference and shows what those numbers can and cannot detect.",
    },
  ],

  why: [
    {
      type: "p",
      text: "Accuracy hides the kinds of mistakes. Keep every negative test sentence but only one positive in nine, and the same classifier still scores 76.0% — while answering “negative” for everything would score 90.0%. Of its 362 “positive” calls, only 98 are right (27.1% precision).",
    },
    {
      type: "p",
      text: "Test sets drawn like the training data flatter a model. On 1,699 sentences from customer reviews of cameras, phones and music players, the movie-trained classifier is right 63.2% of the time — barely above the 62.7% of always answering “positive”. It calls only 38% of the sentences positive when 63% are.",
    },
  ],

  explanation: {
    beginner: [
      {
        type: "p",
        text: "**Four outcomes.** For a positive/negative classifier: true positives (said positive, was positive), false positives (said positive, was negative), false negatives and true negatives. A **confusion matrix** counts each.",
      },
      {
        type: "p",
        text: "**Precision** for a class: of everything the model put in that class, how much belonged there. **Recall**: of everything that belonged there, how much the model found. **F1** combines them. Compute them for each class; the **macro average** treats both classes equally however rare one is.",
      },
      {
        type: "p",
        text: "**Thresholds.** A probabilistic classifier says “positive” when P(positive) is above a threshold, usually 0.5. Lowering it finds more positives (higher recall) but makes more false alarms (lower precision). Pick it for what each error costs.",
      },
      {
        type: "p",
        text: "**Slices and domains.** Split the test set by something meaningful — length, presence of negation, source — and score each part. Then test on data from where the model will actually be used; text from a new domain uses different words in different ways.",
      },
      {
        type: "p",
        text: "**Generated text.** BLEU counts how many short word sequences of the output also appear in a reference; ROUGE does similarly with more weight on recall. Both reward copying the reference’s words, not getting the meaning right.",
      },
    ],
    technical: [
      {
        type: "p",
        text: "**Classification metrics.** precision_c = TP_c/(TP_c + FP_c), recall_c = TP_c/(TP_c + FN_c), F1_c = 2PR/(P + R); macro-F1 averages over classes, micro averages pool counts (for single-label tasks micro-F1 equals accuracy). Under class imbalance, report per-class scores, the majority baseline, and threshold-free summaries such as precision–recall curves.",
      },
      {
        type: "p",
        text: "**Slices and behavioural tests.** Aggregate accuracy averages over phenomena of very different difficulty. Slicing by attributes (negation, length) exposes weak spots; Ribeiro et al.’s CheckList goes further, generating targeted test cases for capabilities such as negation and finding many bugs in models that scored well on held-out data.",
      },
      {
        type: "p",
        text: "**Domain shift.** When p(x) or p(y | x) changes between training and use, held-out accuracy overestimates real performance. Blitzer et al. studied sentiment classifiers moved between product domains and methods to adapt them. Measure on in-domain data, and monitor label proportions: here the classifier’s predicted positive rate (38%) is far from the true rate (63%).",
      },
      {
        type: "p",
        text: "**BLEU** (Papineni et al.) is the geometric mean of clipped n-gram precisions for n = 1…4 times a brevity penalty exp(1 − r/c) when the output is shorter than the reference; it was designed for corpus-level use, and sentence-level scores need smoothing. Post showed that tokenisation and other hidden parameters change BLEU by up to 1.8 points and released **sacrebleu** for comparable scores; the lab reproduces sacrebleu exactly. **ROUGE** (Lin) reports n-gram (ROUGE-N) and longest-common-subsequence (ROUGE-L) overlap as precision, recall and F. Callison-Burch et al. showed that a better BLEU score is neither necessary nor sufficient for better translation quality; human evaluation or learned metrics remain necessary.",
      },
    ],
  },

  analogy: {
    title: "Marking an exam by keywords",
    blocks: [
      {
        type: "p",
        text: "A teacher who marks essays by counting words from the model answer will reward a student who copies the right words in the wrong order, and punish one who explains the same idea in their own words. BLEU and ROUGE mark exactly that way.",
      },
      {
        type: "p",
        text: "Where the analogy fails: a keyword marker is at least consistent and fast, which is why these metrics remain useful for comparing versions of one system on the same data — as long as nobody mistakes the score for quality.",
      },
    ],
  },

  workedExample: {
    title: "One classifier, four views",
    blocks: [
      {
        type: "table",
        caption: "Threshold 0.5 on the 2,132 test sentences",
        head: ["True class", "Predicted negative", "Predicted positive"],
        rows: [
          ["Truly negative (1,066)", "802 TN", "264 FP"],
          ["Truly positive (1,066)", "247 FN", "819 TP"],
        ],
      },
      { type: "p", text: "Positive class: precision 819/1,083 = **75.6%**, recall 819/1,066 = **76.8%**. Accuracy (802 + 819)/2,132 = 76.0%." },
      {
        type: "table",
        caption: "Moving the threshold",
        head: ["Threshold", "Positive precision", "Positive recall", "Accuracy"],
        rows: [
          ["0.3", "58.4%", "95.1%", "63.7%"],
          ["0.5", "75.6%", "76.8%", "76.0%"],
          ["0.7", "93.8%", "39.7%", "68.5%"],
        ],
      },
      {
        type: "table",
        caption: "Accuracy by slice (threshold 0.5)",
        head: ["Slice", "Sentences", "Accuracy"],
        rows: [
          ["With a negation", "559", "**71.0%**"],
          ["Without a negation", "1,573", "77.8%"],
          ["Up to 10 words", "381", "77.2%"],
          ["11–25 words", "1,246", "76.5%"],
          ["Over 25 words", "505", "74.1%"],
        ],
      },
      {
        type: "p",
        text: "Negated sentences are the weak spot, as the preprocessing lesson suggested. Then the domain test: on 1,699 product-review sentences accuracy falls to 63.2% against a 62.7% always-positive baseline.",
      },
      {
        type: "table",
        caption: "Six candidates against “The new library opens on Monday and stays open until nine in the evening.”",
        head: ["Candidate", "BLEU", "ROUGE-1 F", "ROUGE-L F"],
        rows: [
          ["Identical", "100.0", "100.0", "100.0"],
          ["“From Monday, the new library is open each day until 9 pm.” (same meaning)", "7.2", "46.2", "38.5"],
          ["Same words, scrambled", "41.4", "96.3", "74.1"],
          ["“The new library opens on Monday.” (true, incomplete)", "26.8", "60.0", "60.0"],
          ["“… closes … stays closed …” (opposite meaning)", "**57.7**", "**85.7**", "**85.7**"],
          ["“Opening hours are not known yet.”", "2.1", "0.0", "0.0"],
        ],
      },
      { type: "p", text: "The sentence that says the opposite beats the faithful paraphrase on every metric; word salad beats it too." },
    ],
  },

  math: {
    blocks: [
      { type: "equation", expression: "P = TP/(TP + FP),   R = TP/(TP + FN),   F1 = 2PR/(P + R)", meaning: "Precision, recall and F1 for one class." },
      { type: "equation", expression: "macro-F1 = (1/C) Σ_c F1_c", meaning: "Average F1 over classes, each class counting equally." },
      { type: "equation", expression: "BLEU = BP · exp( (1/4) Σ_(n=1..4) log p_n ),   BP = min(1, exp(1 − r/c))", meaning: "BLEU from clipped n-gram precisions p_n, with reference length r and candidate length c." },
      { type: "equation", expression: "ROUGE-L: P = LCS/|candidate|,  R = LCS/|reference|,  F = 2PR/(P + R)", meaning: "ROUGE-L from the longest common subsequence." },
    ],
    notation: [
      { symbol: "TP, FP, FN", meaning: "True positives, false positives, false negatives for a class" },
      { symbol: "p_n", meaning: "Fraction of the candidate’s n-grams found in the reference (counts clipped)" },
      { symbol: "LCS", meaning: "Length of the longest common subsequence of words" },
      { symbol: "C", meaning: "Number of classes" },
    ],
  },

  process: {
    title: "Evaluating an NLP system before use",
    steps: [
      { title: "Define success with the users", text: "Which errors are costly? That decides the metric and the threshold." },
      { title: "Report per class with baselines", text: "Confusion matrix, per-class precision/recall/F1, macro averages, majority and simple baselines." },
      { title: "Tune the threshold on validation data", text: "Never on the test set." },
      { title: "Slice and probe", text: "Score meaningful subsets; write targeted tests (negation, names, typos)." },
      { title: "Test on the deployment domain", text: "Label a sample of real inputs; compare predicted and true label rates." },
      { title: "For generation, add humans", text: "Report sacrebleu/ROUGE with their settings, and check meaning with human or learned evaluation." },
    ],
  },

  interactive: {
    component: "nlp-eval-lab",
    kind: "computation",
    intro:
      "The TF-IDF classifier is trained in your browser on the 8,530 training sentences. Part 1 shows its confusion matrix and per-class scores at any threshold, with an option to make positives rare, its accuracy on slices of the test set, and its accuracy on 1,699 product-review sentences. Part 2 scores six candidate sentences, and one of your own, against a reference with BLEU and ROUGE.",
    tryThis: [
      "Move the threshold from 0.5 to 0.3 and to 0.7. Watch positive precision and recall trade places.",
      "Tick “Make positives rare” and compare accuracy with “Always say negative”.",
      "Read the slice table: which slice is weakest?",
      "Compare movie-test accuracy with product-review accuracy and the always-positive baseline.",
      "Write a paraphrase of the reference in your own words and see its BLEU.",
    ],
    expect: [
      { action: "Threshold 0.5", result: "TP 819, FP 264, FN 247, TN 802; positive precision 75.6%, recall 76.8%." },
      { action: "Threshold 0.3 / 0.7", result: "Recall 95.1% at precision 58.4% / precision 93.8% at recall 39.7%." },
      { action: "Make positives rare", result: "1,184 sentences, 118 positive: accuracy 76.0%, always-negative 90.0%, positive precision 27.1%." },
      { action: "Slices", result: "With a negation 71.0% (559 sentences); without 77.8%; over 25 words 74.1%." },
      { action: "Product reviews", result: "63.2% against 62.7% for always-positive; 38% predicted positive, 63% truly positive." },
      { action: "Generation metrics", result: "The paraphrase gets BLEU 7.2; the opposite-meaning sentence 57.7." },
    ],
  },

  code: {
    label: "evaluate.py",
    language: "Python",
    source: `import numpy as np
import sacrebleu
from nltk.corpus import product_reviews_1, sentence_polarity
from rouge_score import rouge_scorer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split

texts = [" ".join(s) for c in ("pos", "neg") for s in sentence_polarity.sents(categories=c)]
y = np.array([1] * 5331 + [0] * 5331)
tr_x, te_x, tr_y, te_y = train_test_split(texts, y, test_size=0.2, stratify=y, random_state=0)
vec = TfidfVectorizer()
clf = LogisticRegression(max_iter=1000).fit(vec.fit_transform(tr_x), tr_y)
p = clf.predict_proba(vec.transform(te_x))[:, 1]
print(classification_report(te_y, p >= 0.5, target_names=["negative", "positive"], digits=3))

neg = np.array([any(w in ("not", "no", "never") or w.endswith("n't") for w in s.split()) for s in te_x])
print(f"with a negation: {((p >= 0.5) == te_y)[neg].mean():.3f} ({neg.sum()} sentences); without: {((p >= 0.5) == te_y)[~neg].mean():.3f}")

# A new domain: sentences about cameras, phones and players with a +/- opinion mark.
prod_x, prod_y = [], []
for review in product_reviews_1.reviews():
    for line in review.review_lines:
        signs = {int(s) > 0 for _, s in line.features if s}
        if len(signs) == 1:                   # every opinion mark points the same way
            prod_x.append(" ".join(line.sent))
            prod_y.append(int(signs.pop()))
prod_y = np.array(prod_y)
acc = (clf.predict(vec.transform(prod_x)) == prod_y).mean()
print(f"product reviews: accuracy {acc:.3f}, always 'positive' {prod_y.mean():.3f}, n = {len(prod_y)}")

ref = "The new library opens on Monday and stays open until nine in the evening."
scorer = rouge_scorer.RougeScorer(["rouge1", "rougeL"])
for cand in ["From Monday, the new library is open each day until 9 pm.", "The new library closes on Monday and stays closed until nine in the evening."]:
    s = scorer.score(ref, cand)
    print(f"BLEU {sacrebleu.sentence_bleu(cand, [ref]).score:5.1f}  ROUGE-1 {s['rouge1'].fmeasure:.3f}  ROUGE-L {s['rougeL'].fmeasure:.3f}  {cand}")`,
    walkthrough: [
      { lines: "10–16", text: "The TF-IDF + logistic regression baseline and scikit-learn’s per-class report at threshold 0.5." },
      { lines: "18–19", text: "Accuracy on test sentences with and without a negation." },
      { lines: "22–31", text: "Hu & Liu’s product reviews from NLTK: keep sentences whose opinion marks all point the same way, then score the movie model on them." },
      { lines: "33–37", text: "sacrebleu’s sentence BLEU and rouge-score’s ROUGE-1 and ROUGE-L for a paraphrase and an opposite-meaning sentence." },
    ],
    shapes: [
      { name: "p", shape: "(2,133,)", meaning: "P(positive) for each test sentence" },
      { name: "prod_x", shape: "1,700 strings", meaning: "Product-review sentences with an unambiguous opinion" },
    ],
    output: {
      label: "Output",
      text: `              precision    recall  f1-score   support

    negative      0.738     0.769     0.753      1067
    positive      0.758     0.727     0.742      1066

    accuracy                          0.748      2133
   macro avg      0.748     0.748     0.748      2133
weighted avg      0.748     0.748     0.748      2133

with a negation: 0.680 (434 sentences); without: 0.765
product reviews: accuracy 0.638, always 'positive' 0.627, n = 1700
BLEU   7.2  ROUGE-1 0.462  ROUGE-L 0.385  From Monday, the new library is open each day until 9 pm.
BLEU  57.7  ROUGE-1 0.857  ROUGE-L 0.857  The new library closes on Monday and stays closed until nine in the evening.`,
      note: "Produced by running the script with scikit-learn, sacrebleu and rouge-score. Its split, tokenizer and negation rule differ from the lab’s, so the numbers differ slightly (product reviews 63.8% vs a 62.7% baseline here; 63.2% vs 62.7% in the lab), but every conclusion is the same. The BLEU and ROUGE values match the lab exactly.",
    },
  },

  useCases: [
    {
      title: "Moderation and triage",
      text: "Threshold choice decides how many harmful messages are missed versus how many innocent ones are flagged; per-class recall is the number to watch.",
    },
    {
      title: "Translation and summarisation development",
      text: "sacrebleu and ROUGE track progress between versions of one system on fixed test sets; human evaluation decides releases.",
    },
    {
      title: "Deploying to a new market or product line",
      text: "A labelled sample from the new domain, scored per class and per slice, shows whether the model needs adapting.",
    },
  ],

  mistakes: [
    {
      kind: "mistake",
      title: "Reporting accuracy alone on imbalanced data",
      text: "With rare positives, always predicting the majority class beats the model on accuracy while finding nothing.",
    },
    {
      kind: "mistake",
      title: "Tuning the threshold on the test set",
      text: "That is fitting to the test data; choose it on validation data and report the test once.",
    },
    {
      kind: "misconception",
      title: "“High BLEU means a good translation”",
      text: "BLEU measures overlap with one reference. A paraphrase scores low; an output that reverses the meaning can score high.",
    },
    {
      kind: "mistake",
      title: "Comparing BLEU across papers",
      text: "Tokenisation and settings change scores; report the sacrebleu signature or compute all systems with the same tool.",
    },
    {
      kind: "limitation",
      title: "In-domain test sets are optimistic",
      text: "A test set drawn like the training data cannot reveal domain shift; only data from the real setting can.",
    },
  ],

  exercise: {
    prompt: [
      { type: "p", text: "A spam filter is tested on 1,000 messages, 50 of them spam. It flags 60 messages, 40 of which are spam." },
      {
        type: "list",
        ordered: true,
        items: [
          "Write the confusion matrix and compute accuracy, spam precision, spam recall and spam F1.",
          "What accuracy does “never flag anything” get? What does that tell you?",
          "Reference “the cat sat on the mat”, candidate “the cat is on the mat”. Compute ROUGE-1 precision, recall and F1.",
          "Propose one slice and one domain test for the spam filter.",
        ],
      },
    ],
    hints: ["TP = 40, FP = 20, FN = 10.", "950 non-spam.", "Count shared words, clipping repeats.", "Think about who sends messages and how."],
    solution: [
      { type: "p", text: "TP 40, FP 20, FN 10, TN 930. Accuracy (40 + 930)/1,000 = **97.0%**; precision 40/60 = **66.7%**; recall 40/50 = **80.0%**; F1 = 2·0.667·0.8/1.467 ≈ **72.7%**." },
      { type: "p", text: "Never flagging scores **95.0%** — only 2 points below the filter. Accuracy is the wrong headline here; spam precision and recall are what matter." },
      { type: "p", text: "Shared words (clipped): the ×2, cat, on, mat = 5 of 6 in each. Precision 5/6, recall 5/6, F1 **0.833**." },
      { type: "p", text: "Slice: messages containing links, or very short messages. Domain test: messages from a new country or a new product’s users, labelled and scored separately." },
    ],
  },

  quiz: [
    {
      question: "With positives made rare in the lab, the classifier’s accuracy is 76.0% and always answering “negative” gets 90.0%. What should you report?",
      options: [
        "Accuracy only",
        "Per-class precision and recall alongside the majority baseline",
        "Nothing; the model is useless",
        "Only the number of positives",
      ],
      answer: 1,
      explanation: "Positive precision is 27.1% and recall 83.1%: those describe what the model does for the rare class.",
    },
    {
      question: "Lowering the decision threshold from 0.5 to 0.3 typically…",
      options: [
        "…raises recall of the positive class and lowers its precision",
        "…raises both",
        "…lowers both",
        "…has no effect",
      ],
      answer: 0,
      explanation: "More sentences are called positive: more found, more false alarms (95.1% recall, 58.4% precision in the lab).",
    },
    {
      question: "Why does the movie-trained model do poorly on product reviews?",
      options: [
        "Product reviews are shorter",
        "The vocabulary and the meaning of words differ between domains, and the label balance differs too",
        "The test set is too large",
        "TF-IDF cannot handle numbers",
      ],
      answer: 1,
      explanation: "Domain shift: words like “battery” were never seen, and label proportions changed.",
    },
    {
      question: "In the lab, which candidate scores highest BLEU after the identical sentence?",
      options: ["The faithful paraphrase", "The sentence with the opposite meaning", "The unrelated sentence", "The incomplete sentence"],
      answer: 1,
      explanation: "It shares most words and word sequences with the reference: 57.7, against 7.2 for the paraphrase.",
    },
    {
      question: "Why did Post propose sacrebleu?",
      options: [
        "To make BLEU correlate perfectly with humans",
        "Because hidden settings such as tokenisation change BLEU, making scores incomparable across papers",
        "To replace ROUGE",
        "To speed up translation",
      ],
      answer: 1,
      explanation: "He found differences of up to 1.8 BLEU between common configurations.",
    },
  ],

  glossary: [
    { term: "Confusion matrix", definition: "Counts of each true class against each predicted class." },
    { term: "Precision / recall", definition: "Correct among predicted members of a class / found among true members." },
    { term: "F1", definition: "The harmonic mean of precision and recall." },
    { term: "Macro average", definition: "The unweighted mean of a metric over classes." },
    { term: "Decision threshold", definition: "The probability above which a classifier predicts the positive class." },
    { term: "Slice", definition: "A meaningful subset of the test data scored separately." },
    { term: "Domain shift", definition: "A difference between training data and the data a model meets in use." },
    { term: "BLEU / ROUGE", definition: "Overlap metrics between generated text and references, precision-oriented and recall-oriented." },
  ],

  references: [
    {
      title: "Bleu: a Method for Automatic Evaluation of Machine Translation",
      source: "Kishore Papineni, Salim Roukos, Todd Ward & Wei-Jing Zhu, ACL 2002",
      url: "https://aclanthology.org/P02-1040/",
      note: "Modified n-gram precision with a brevity penalty, proposed as a quick, inexpensive automatic evaluation.",
    },
    {
      title: "ROUGE: A Package for Automatic Evaluation of Summaries",
      source: "Chin-Yew Lin, Text Summarization Branches Out workshop, 2004",
      url: "https://aclanthology.org/W04-1013/",
      note: "Recall-Oriented Understudy for Gisting Evaluation: n-gram, LCS and other overlap measures against human summaries.",
    },
    {
      title: "A Call for Clarity in Reporting BLEU Scores",
      source: "Matt Post, WMT 2018 (arXiv:1804.08771)",
      url: "https://arxiv.org/abs/1804.08771",
      note: "BLEU is a parameterised metric; settings change scores by up to 1.8 points; introduces sacrebleu.",
    },
    {
      title: "Re-evaluating the Role of Bleu in Machine Translation Research",
      source: "Chris Callison-Burch, Miles Osborne & Philipp Koehn, EACL 2006",
      url: "https://aclanthology.org/E06-1032/",
      note: "An improved BLEU score is neither necessary nor sufficient for an actual improvement in translation quality.",
    },
    {
      title: "Beyond Accuracy: Behavioral Testing of NLP Models with CheckList",
      source: "Marco Tulio Ribeiro, Tongshuang Wu, Carlos Guestrin & Sameer Singh, ACL 2020 (arXiv:2005.04118)",
      url: "https://arxiv.org/abs/2005.04118",
      note: "Held-out accuracy often overestimates performance; targeted capability tests found new bugs in well-tested models.",
    },
    {
      title: "Biographies, Bollywood, Boom-boxes and Blenders: Domain Adaptation for Sentiment Classification",
      source: "John Blitzer, Mark Dredze & Fernando Pereira, ACL 2007",
      url: "https://aclanthology.org/P07-1056/",
      note: "Sentiment classifiers moved between product domains, and a measure of domain similarity that predicts how well they transfer.",
    },
    {
      title: "Mining and Summarizing Customer Reviews",
      source: "Minqing Hu & Bing Liu, KDD 2004; Customer Review Datasets (5 products)",
      url: "https://www.cs.uic.edu/~liub/FBS/sentiment-analysis.html",
      note: "The product-review sentences with opinion annotations used for the domain test.",
    },
  ],

  next: [
    { pathSlug: "nlp-language-models", topicSlug: "text-preprocessing", reason: "Back to the pipeline, with slices and flip counts as tools." },
    { pathSlug: "llms-generative-ai", topicSlug: "self-attention-positional", reason: "Transformers, the models these evaluation habits are most needed for." },
    { pathSlug: "ml-foundations", topicSlug: "metrics-cross-validation", reason: "Precision–recall curves and cross-validation in general." },
  ],

  teaching: {
    notes: [
      "Ask students to guess the always-negative accuracy before ticking “Make positives rare”.",
      "Have each student write a paraphrase of the reference and compare BLEU scores across the room.",
      "Frame domain shift as a deployment story: who will use the model, on what text?",
    ],
    demo: "Run scikit-learn’s `classification_report` and `PrecisionRecallDisplay` on the baseline; then compute `sacrebleu.corpus_bleu` for two translation systems and show its signature string.",
    discussion: [
      "For a model that flags suicidal messages for human review, which threshold would you choose, and who should decide?",
      "If BLEU is flawed, why is it still widely used?",
      "How would you build a test set for a domain where no labelled data exists yet?",
    ],
    misconceptions: [
      "Accuracy is enough when classes are roughly balanced in the test set.",
      "A held-out test set shows performance in deployment.",
      "Overlap metrics measure meaning.",
    ],
    challenge: {
      prompt: "Design an evaluation for a sentiment model to be used on customer emails about a phone company, given only 300 hours of annotator time.",
      answer: [
        { type: "p", text: "Label a random sample of real emails (the deployment domain) for the test set, stratified so rare but important cases — complaints, cancellations — are present; report per-class precision and recall with confidence intervals and the majority baseline." },
        { type: "p", text: "Add targeted tests (negation, sarcasm markers, mixed sentiment, product names) and slices by email length and topic; choose the threshold on a separate validation sample, and plan to re-label a sample periodically to watch for drift." },
      ],
    },
  },
};
