import type { Lesson } from "../../types/content";

/*
 * Sequence models and attention. The two readers (public/datasets/sequence-models.json) were trained
 * in PyTorch by tests/fixtures/make_sequence_models.py; src/lib/sequence.ts reproduces their logits on
 * every test sentence, and the RNN/LSTM gradients and scaled dot-product attention match PyTorch
 * autograd (tests/nlp.test.ts), where every quoted number is asserted. The code output was produced
 * by running the script with PyTorch.
 */
export const sequenceModelsAttention: Lesson = {
  id: "sequence-models-attention",
  pathSlug: "nlp-language-models",
  topicSlug: "sequence-models-attention",
  title: "Sequence models and attention",
  summary:
    "A recurrent network reads a sentence one token at a time, carrying a hidden state forward. Plain RNNs struggle to learn from words far back because the training signal shrinks at every step; LSTMs add gates that let it through. Attention goes further: every position can look directly at every other, weighted by similarity.",
  level: "intermediate",
  minutes: [60, 80],
  objectives: [
    "Describe how an **RNN** and an **LSTM** update their state token by token",
    "Explain **vanishing gradients** through time and how the LSTM’s **forget gate** counters them",
    "Compute **scaled dot-product attention** by hand for a small example",
    "Interpret small sequence models honestly: compare them with a **bag-of-words baseline**, and treat attention weights as **not an explanation**",
  ],
  prerequisites: [
    { label: "Embeddings", href: "/learn/nlp-language-models/embeddings" },
    { label: "Backpropagation", href: "/learn/deep-learning/backpropagation" },
    { label: "Layers and activations", href: "/learn/deep-learning/layers-activations" },
  ],

  intro: [
    {
      type: "p",
      text: "Bag-of-words models discard order. **Sequence models** keep it: they read tokens in order and maintain a **hidden state** — a vector summarising what has been read so far. The final state (or all states) feeds a classifier or generates the next token.",
    },
    {
      type: "p",
      text: "The lab has two small readers trained for this site on the 8,530 training sentences: a tanh **RNN** and an **LSTM**, each with 32 hidden units, reading the 50-number word vectors from the previous lesson. You can watch their opinion change word by word.",
    },
  ],

  why: [
    {
      type: "p",
      text: "Order matters in language: “i expected to hate it , but it won me over” ends positive. After reading it, the LSTM says 60% positive; the RNN, 22%. On the whole test set the LSTM is right 69.6% of the time and the RNN 63.0% — while averaging the same vectors gives 66.3% and the TF-IDF bag of words 76.0%. Small sequence models trained on little data are not automatically better.",
    },
    {
      type: "p",
      text: "Why plain RNNs struggle is measurable. In a randomly initialised RNN reading 40 inputs, the gradient reaching the first input is 6.0 × 10⁻¹⁴ times the gradient reaching the last: the network cannot learn what early words mean for the output. That problem motivated LSTMs, then attention — the core of the transformer.",
    },
  ],

  explanation: {
    beginner: [
      {
        type: "p",
        text: "**An RNN** keeps one vector, the hidden state. For each new word it mixes the word’s vector with the previous state, squashes the result with tanh, and that becomes the new state. The same weights are used at every step.",
      },
      {
        type: "p",
        text: "**Why early words fade.** Training adjusts weights by sending an error signal backwards through every step. At each step the signal is multiplied by numbers that are usually smaller than 1, so after many steps it all but disappears. Words near the start barely influence learning.",
      },
      {
        type: "p",
        text: "**An LSTM** adds a second vector, the **cell state**, and three **gates** — numbers between 0 and 1 that decide how much to forget from the cell, how much new information to write, and how much to show as output. When the forget gate stays near 1, the cell carries information (and the error signal) across many steps.",
      },
      {
        type: "p",
        text: "**Attention** lets a position look at all positions directly. It scores each other word by how well its **key** matches the current word’s **query**, turns the scores into weights that sum to 1 (softmax), and takes the weighted average of their **values**. No long chain of steps is needed.",
      },
    ],
    technical: [
      {
        type: "p",
        text: "**RNN** (PyTorch’s form): h_t = tanh(W_ih x_t + b_ih + W_hh h_{t−1} + b_hh). Backpropagation through time gives ∂h_T/∂h_t = Π_{k=t+1..T} diag(1 − h_k²) W_hh. If the largest singular value of W_hh times the tanh derivative stays below 1, this product shrinks exponentially (vanishing); above 1 it can grow (exploding). Bengio et al. described both problems; Pascanu et al. analysed them and proposed gradient-norm clipping for exploding gradients.",
      },
      {
        type: "p",
        text: "**LSTM** (Hochreiter & Schmidhuber; forget gate added later by Gers et al.): i, f, o = σ(·), g = tanh(·) from x_t and h_{t−1}; c_t = f ⊙ c_{t−1} + i ⊙ g; h_t = o ⊙ tanh(c_t). Along the cell path the gradient is multiplied by f at each step rather than by a weight matrix, so with f ≈ 1 it is preserved. Jozefowicz et al. found that initialising the forget-gate bias to 1 closes much of the gap between the LSTM and the GRU.",
      },
      {
        type: "p",
        text: "**Attention.** Bahdanau et al. let a translation decoder soft-search the encoder states instead of compressing the whole source into one fixed-length vector. Vaswani et al.’s **scaled dot-product attention** computes softmax(QKᵀ/√d_k)V; the √d_k keeps dot products from growing with dimension and pushing the softmax into regions with tiny gradients. Self-attention uses the same sequence for queries, keys and values, with learned projections W_Q, W_K, W_V.",
      },
      {
        type: "p",
        text: "**Interpretation.** Attention weights are tempting as explanations, but Jain and Wallace found them frequently uncorrelated with gradient-based importance, and that very different attention distributions can yield the same predictions. Treat them like the saliency maps in the vision path: hypotheses to test.",
      },
    ],
  },

  analogy: {
    title: "Passing a message along a line versus a group chat",
    blocks: [
      {
        type: "p",
        text: "An RNN is a message whispered down a line of 40 people: each passes on a slightly garbled version, and the first speaker’s words barely reach the end. An LSTM gives each person a notebook they can copy forward unchanged. Attention is a group chat: anyone can read anyone’s message directly and decide whose to weigh most.",
      },
      {
        type: "p",
        text: "Where the analogy fails: in training, the problem is not only the message going forward but the error signal travelling backwards to adjust early weights — and the group chat costs a reply from everyone to everyone, which grows with the square of the length.",
      },
    ],
  },

  workedExample: {
    title: "Attention weights by hand",
    blocks: [
      { type: "p", text: "Query q = (1, 0, 1, 0). Five keys, and values equal to their positions 0–4:" },
      {
        type: "table",
        caption: "Scaled dot-product attention with d = 4",
        head: ["Key", "q · k", "÷ √4", "e^score", "weight"],
        rows: [
          ["(1, 0, 1, 0)", "2", "1.0", "2.718", "**0.339**"],
          ["(0, 1, 0, 1)", "0", "0.0", "1.000", "0.125"],
          ["(1, 1, 0, 0)", "1", "0.5", "1.649", "0.206"],
          ["(0.5, 0, 0.5, 0)", "1", "0.5", "1.649", "0.206"],
          ["(0, 0, 0, 0)", "0", "0.0", "1.000", "0.125"],
        ],
      },
      {
        type: "p",
        text: "The e^score column sums to 8.016; dividing gives the weights. Output = 0·0.339 + 1·0.125 + 2·0.206 + 3·0.206 + 4·0.125 = **1.652**. The best-matching key gets the most weight, but every position contributes.",
      },
      {
        type: "p",
        text: "Now the readers on “the acting is good but the plot is a mess”. The LSTM’s chance of positive rises from 34% to 62% at “good” and 71% after “but”, then falls to 12% by “mess” — it changes its mind at the right place. The RNN ends at 45%. On “not bad at all” both end negative (RNN 19%, LSTM 20%): neither learned that “not” flips “bad”.",
      },
    ],
  },

  math: {
    blocks: [
      { type: "equation", expression: "h_t = tanh( W_ih x_t + b_ih + W_hh h_(t−1) + b_hh )", meaning: "One step of a tanh RNN." },
      { type: "equation", expression: "∂h_T / ∂h_t = Π_(k=t+1..T) diag(1 − h_k²) W_hh", meaning: "Backpropagation through time: a product of T − t Jacobians, which tends to vanish or explode." },
      { type: "equation", expression: "c_t = f_t ⊙ c_(t−1) + i_t ⊙ g_t,   h_t = o_t ⊙ tanh(c_t)", meaning: "LSTM cell and output; f, i, o are sigmoid gates and g a tanh candidate." },
      { type: "equation", expression: "Attention(Q, K, V) = softmax( Q Kᵀ / √d_k ) V", meaning: "Scaled dot-product attention." },
    ],
    notation: [
      { symbol: "x_t, h_t", meaning: "Input vector and hidden state at step t" },
      { symbol: "c_t", meaning: "LSTM cell state" },
      { symbol: "f_t, i_t, o_t", meaning: "Forget, input and output gates, each between 0 and 1" },
      { symbol: "Q, K, V", meaning: "Queries, keys and values (one row per position)" },
      { symbol: "d_k", meaning: "Dimension of queries and keys" },
    ],
  },

  process: {
    title: "Building a sequence classifier",
    steps: [
      { title: "Start from the baseline", text: "Know the bag-of-words score on the same split before training anything recurrent." },
      { title: "Embed and batch", text: "Token IDs to embeddings; pad, and pack or mask so padding is ignored." },
      { title: "Choose the encoder", text: "LSTM or GRU for a small recurrent model (forget-gate bias near 1); a transformer encoder when data or a pretrained model allows." },
      { title: "Pool and classify", text: "Last hidden state, mean of states (masked), or attention pooling, then a linear layer." },
      { title: "Train with care", text: "Gradient clipping, validation-based early stopping, several seeds." },
      { title: "Check behaviour, not just accuracy", text: "Read predictions on negation and contrast (“but”) and long sentences; compare with the baseline." },
    ],
  },

  interactive: {
    component: "sequence-lab",
    kind: "computation",
    intro:
      "Part 1 runs the two trained readers on any sentence and shows their chance of “positive” after every word. Part 2 computes, for random RNN and LSTM weights, how strongly the last state depends on each of 40 inputs — the gradient that training would use. Part 3 works out attention over a sentence’s word vectors: pick a query word and see the weights.",
    tryThis: [
      "Run the four preset sentences and note where each reader changes its mind.",
      "Type your own sentence with “but” or “not” and compare the two readers.",
      "In part 2, compare the RNN at weight scale 1× with the LSTM at forget-gate bias 0, 1, 2 and 3.",
      "Raise the RNN’s weight scale to 3×. What happens to the gradient from the first word?",
      "In part 3, pick “good” as the query, then raise the score multiplier to 8×. Which words get the weight?",
    ],
    expect: [
      { action: "“an utterly charming and hilarious film”", result: "Both end confident: RNN 87%, LSTM 89% positive." },
      { action: "“i expected to hate it , but it won me over”", result: "The LSTM recovers to 60% after “but … won me over”; the RNN stays at 22%." },
      { action: "RNN, scale 1×", result: "The first word’s gradient is 6.0 × 10⁻¹⁴ times the last word’s." },
      { action: "LSTM, forget-gate bias 0 → 1 → 2 → 3", result: "3.6 × 10⁻⁹ → 6.9 × 10⁻⁴ → 8.5 × 10⁻² → 0.34." },
      { action: "Attention, query “good”, 1× then 8×", result: "At 1× the weights are nearly even (10–13%); at 8×, “acting” gets 27% and “mess” 18%." },
    ],
  },

  code: {
    label: "gradients_and_attention.py",
    language: "Python",
    source: `import torch
import torch.nn.functional as F

torch.manual_seed(0)
T, D, H = 40, 16, 32
x = torch.randn(T, 1, D, requires_grad=True)

# How strongly does the last hidden state depend on each input?  |d sum(h_T) / d x_t|
for name, net in [("RNN", torch.nn.RNN(D, H)), ("LSTM", torch.nn.LSTM(D, H)), ("LSTM, forget bias 2", torch.nn.LSTM(D, H))]:
    if "bias" in name:
        with torch.no_grad():
            for b in (net.bias_ih_l0, net.bias_hh_l0):
                b[H : 2 * H] = 1.0              # the two biases add up: forget-gate bias 2
    out, _ = net(x)
    (g,) = torch.autograd.grad(out[-1].sum(), x)
    norms = g[:, 0].norm(dim=1)
    print(f"{name:20s} first word / last word: {norms[0] / norms[-1]:.1e}")

# Scaled dot-product attention for one query over five positions.
q = torch.tensor([[1.0, 0.0, 1.0, 0.0]])
K = torch.tensor([[1.0, 0.0, 1.0, 0.0], [0.0, 1.0, 0.0, 1.0], [1.0, 1.0, 0.0, 0.0], [0.5, 0.0, 0.5, 0.0], [0.0, 0.0, 0.0, 0.0]])
V = torch.arange(5.0).unsqueeze(1)          # each value is just its position number
w = F.softmax(q @ K.T / K.shape[1] ** 0.5, dim=-1)
print("weights:", [round(v, 3) for v in w[0].tolist()])
print("output:", round((w @ V).item(), 3), "=", round(F.scaled_dot_product_attention(q, K, V).item(), 3))`,
    walkthrough: [
      { lines: "4–6", text: "40 random inputs of 16 numbers, tracked by autograd." },
      { lines: "9–13", text: "A tanh RNN, an LSTM, and an LSTM whose forget-gate biases (rows H to 2H of both bias vectors) are set to 1 each, so they add up to 2." },
      { lines: "14–17", text: "Run each network, differentiate the sum of its last hidden state with respect to every input, and compare the first input’s gradient with the last’s." },
      { lines: "20–23", text: "The worked example: one query, five keys, values 0–4, softmax of scores divided by √4." },
      { lines: "24–25", text: "Print the weights, and check the result against PyTorch’s `scaled_dot_product_attention`." },
    ],
    shapes: [
      { name: "x", shape: "(40, 1, 16)", meaning: "Sequence length, batch, input size (PyTorch’s default layout)" },
      { name: "out", shape: "(40, 1, 32)", meaning: "Hidden state after every step" },
      { name: "g", shape: "(40, 1, 16)", meaning: "Gradient of the sum of the last state with respect to each input" },
      { name: "w", shape: "(1, 5)", meaning: "Attention weights of the query over the five keys" },
    ],
    output: {
      label: "Output",
      text: `RNN                  first word / last word: 1.1e-12
LSTM                 first word / last word: 8.6e-09
LSTM, forget bias 2  first word / last word: 1.8e-01
weights: [0.339, 0.125, 0.206, 0.206, 0.125]
output: 1.652 = 1.652`,
      note: "Produced by running the script with PyTorch. PyTorch’s own random initialisation differs from the lab’s seeded weights, so the ratios differ (RNN 1.1 × 10⁻¹² here, 6.0 × 10⁻¹⁴ in the lab), but the order is the same: the RNN loses the early signal, the LSTM keeps more, and a positive forget-gate bias keeps far more.",
    },
  },

  useCases: [
    {
      title: "Streaming and on-device text",
      text: "Small LSTMs and GRUs process tokens one at a time with constant memory, which suits keyboards, speech front ends and sensors.",
    },
    {
      title: "Sequence labelling",
      text: "Bidirectional LSTMs were long the standard for tagging tasks such as named-entity recognition, one prediction per token.",
    },
    {
      title: "Transformers",
      text: "Self-attention, built from the scaled dot-product formula above, is the core operation of BERT, GPT and their successors (next path).",
    },
  ],

  mistakes: [
    {
      kind: "mistake",
      title: "Assuming a sequence model must beat bag-of-words",
      text: "On 8,530 sentences, the lab’s LSTM (69.6%) loses to TF-IDF (76.0%). Data size and pretraining matter more than architecture here.",
    },
    {
      kind: "mistake",
      title: "Forgetting to mask or pack padding",
      text: "An RNN that reads padding after a short sentence summarises the padding too; its last state is no longer the sentence’s.",
    },
    {
      kind: "misconception",
      title: "“Attention weights explain the prediction”",
      text: "They show how values were mixed at one layer, not why the output is what it is; different weights can give the same prediction.",
    },
    {
      kind: "limitation",
      title: "Sequential computation",
      text: "RNNs process one step at a time, which limits parallel training on long sequences — a key motivation for the transformer.",
    },
    {
      kind: "limitation",
      title: "Small readers, small data",
      text: "Both readers here fail on “not bad at all”. Learning negation reliably takes far more data or a pretrained model.",
    },
  ],

  exercise: {
    prompt: [
      { type: "p", text: "A 1-dimensional RNN: h_t = tanh(w·h_(t−1) + x_t), h_0 = 0, with w = 0.5." },
      {
        type: "list",
        ordered: true,
        items: [
          "For inputs x = (1, 0, 0), compute h_1, h_2, h_3.",
          "Compute ∂h_3/∂x_1 by the chain rule.",
          "An LSTM-like cell instead uses c_t = f·c_(t−1) + x_t with f = 0.95 and no tanh. What is ∂c_3/∂x_1? And after 40 steps?",
          "Attention with query q = (2, 0) over keys k1 = (1, 0), k2 = (0, 1) and d = 2: compute the weights.",
        ],
      },
    ],
    hints: [
      "tanh(1) ≈ 0.762.",
      "Multiply (1 − h_t²)·w along the way.",
      "Each step multiplies by f.",
      "Scores 2/√2 and 0/√2, then softmax.",
    ],
    solution: [
      { type: "p", text: "h_1 = tanh(1) = **0.762**; h_2 = tanh(0.381) = **0.364**; h_3 = tanh(0.182) = **0.180**." },
      {
        type: "p",
        text: "∂h_3/∂x_1 = (1 − h_1²)·w·(1 − h_2²)·w·(1 − h_3²) = 0.420 × 0.5 × 0.868 × 0.5 × 0.968 ≈ **0.088** — already an order of magnitude below ∂h_3/∂x_3 = 1 − h_3² ≈ 0.968.",
      },
      { type: "p", text: "∂c_3/∂x_1 = f² = **0.9025**; after 40 steps, 0.95³⁹ ≈ **0.135**. A forget gate near 1 keeps the signal far longer." },
      { type: "p", text: "Scores: 2/√2 ≈ 1.414 and 0. Weights: e^1.414 / (e^1.414 + 1) ≈ 4.11/5.11 = **0.804** and **0.196**." },
    ],
  },

  quiz: [
    {
      question: "What does an RNN carry from one token to the next?",
      options: ["The whole sentence", "A hidden-state vector", "The vocabulary", "Nothing"],
      answer: 1,
      explanation: "h_t summarises everything read so far and is combined with the next input.",
    },
    {
      question: "Why do plain RNNs learn little from words far back?",
      options: [
        "They cannot store numbers",
        "The gradient is multiplied by a Jacobian at every step and typically shrinks exponentially",
        "They skip early words",
        "Their vocabulary is too small",
      ],
      answer: 1,
      explanation: "In the lab the first of 40 words gets 6.0 × 10⁻¹⁴ of the last word’s gradient.",
    },
    {
      question: "How does an LSTM keep the training signal over many steps?",
      options: [
        "By using more hidden units",
        "Its cell state is updated additively and multiplied by a forget gate that can stay near 1",
        "By reading the sentence backwards",
        "By removing tanh everywhere",
      ],
      answer: 1,
      explanation: "Along the cell path the gradient is scaled by f per step; raising the forget-gate bias increases f.",
    },
    {
      question: "In scaled dot-product attention, why divide by √d_k?",
      options: [
        "To make weights sum to 1",
        "To stop dot products growing with dimension and saturating the softmax",
        "To remove negative scores",
        "To speed up matrix multiplication",
      ],
      answer: 1,
      explanation: "Vaswani et al. scale so that large d_k does not push softmax into regions with tiny gradients.",
    },
    {
      question: "The lab’s LSTM reaches 69.6% and the TF-IDF model 76.0%. What is the most sensible reading?",
      options: [
        "LSTMs are useless",
        "With 8,530 sentences and no pretraining, the simpler model wins; architecture alone does not guarantee better results",
        "The test set is wrong",
        "TF-IDF understands order",
      ],
      answer: 1,
      explanation: "Sequence models need more data or pretrained weights to show their advantage.",
    },
  ],

  glossary: [
    { term: "Recurrent neural network (RNN)", definition: "A network that applies the same step to each token, carrying a hidden state forward." },
    { term: "Backpropagation through time", definition: "Backpropagation on the unrolled sequence, through every step." },
    { term: "Vanishing / exploding gradient", definition: "Gradients that shrink or grow exponentially with the number of steps." },
    { term: "LSTM", definition: "A recurrent unit with a cell state and input, forget and output gates." },
    { term: "Forget gate", definition: "The LSTM gate that scales the previous cell state; near 1 means remember." },
    { term: "Attention", definition: "A weighted average of values, with weights from a softmax over query–key scores." },
    { term: "Query, key, value", definition: "What a position looks for, what each position offers to be matched on, and what it contributes." },
    { term: "Self-attention", definition: "Attention in which a sequence attends to itself." },
  ],

  references: [
    {
      title: "Long Short-Term Memory",
      source: "Sepp Hochreiter & Jürgen Schmidhuber, Neural Computation 9(8):1735–1780, 1997",
      url: "https://mlanthology.org/neco/1997/hochreiter1997neco-long",
      note: "Backpropagated error tends to blow up or vanish, depending exponentially on the size of the weights; the LSTM’s gated constant error carousel addresses it.",
    },
    {
      title: "On the difficulty of training Recurrent Neural Networks",
      source: "Razvan Pascanu, Tomas Mikolov & Yoshua Bengio, ICML 2013 (arXiv:1211.5063)",
      url: "https://arxiv.org/abs/1211.5063",
      note: "Analyses the vanishing and exploding gradient problems described by Bengio et al. (1994) and proposes gradient-norm clipping.",
    },
    {
      title: "An Empirical Exploration of Recurrent Network Architectures",
      source: "Rafal Jozefowicz, Wojciech Zaremba & Ilya Sutskever, ICML 2015",
      url: "https://proceedings.mlr.press/v37/jozefowicz15.html",
      note: "Adding a bias of 1 to the LSTM’s forget gate (advocated by Gers et al., 2000) closes the gap between the LSTM and the GRU.",
    },
    {
      title: "Neural Machine Translation by Jointly Learning to Align and Translate",
      source: "Dzmitry Bahdanau, Kyunghyun Cho & Yoshua Bengio, ICLR 2015 (arXiv:1409.0473)",
      url: "https://arxiv.org/abs/1409.0473",
      note: "The fixed-length vector is a bottleneck; the model soft-searches for relevant parts of the source sentence.",
    },
    {
      title: "Attention Is All You Need",
      source: "Ashish Vaswani et al., NeurIPS 2017 (arXiv:1706.03762)",
      url: "https://arxiv.org/abs/1706.03762",
      note: "Scaled dot-product attention softmax(QKᵀ/√d_k)V, and the transformer built on it.",
    },
    {
      title: "Attention is not Explanation",
      source: "Sarthak Jain & Byron C. Wallace, NAACL 2019 (arXiv:1902.10186)",
      url: "https://arxiv.org/abs/1902.10186",
      note: "Attention weights are frequently uncorrelated with gradient-based importance, and different attention distributions can give equivalent predictions.",
    },
  ],

  next: [
    { pathSlug: "nlp-language-models", topicSlug: "nlp-evaluation-applications", reason: "Evaluating these models beyond one accuracy number." },
    { pathSlug: "llms-generative-ai", topicSlug: "self-attention-positional", reason: "Self-attention with learned projections and positions, in the transformer." },
    { pathSlug: "deep-learning", topicSlug: "backpropagation", reason: "The chain rule behind backpropagation through time." },
  ],

  teaching: {
    notes: [
      "Run the “not bad at all” preset early: both readers get it wrong, which keeps expectations honest.",
      "Do the 1-D RNN exercise on the board before part 2 of the lab; the lab is the same calculation with 32 units.",
      "Compute the attention table by hand together; then part 3 is familiar.",
    ],
    demo: "Train a one-layer LSTM classifier with PyTorch on Sentence Polarity for a few epochs, with and without a forget-gate bias of 1, and compare validation accuracy against a TF-IDF baseline.",
    discussion: [
      "Why might a model need to look back 50 words? Find an example sentence.",
      "If attention weights are not explanations, what are they useful for?",
      "Attention compares every position with every other. What does that cost for a 10,000-token document?",
    ],
    misconceptions: [
      "More complex sequence models always beat simple baselines.",
      "LSTMs remember everything.",
      "High attention weight means the word caused the prediction.",
    ],
    challenge: {
      prompt: "The RNN’s gradient ratio improves from 6.0 × 10⁻¹⁴ to 8.4 × 10⁻⁴ when its weights are scaled 3×. Why not simply initialise all RNNs with large weights?",
      answer: [
        { type: "p", text: "Larger recurrent weights push the Jacobian’s norm above 1 in places, so gradients can explode instead, and tanh units saturate (derivative near 0), which slows learning in a different way." },
        { type: "p", text: "Gated units and gradient clipping address the problem more reliably than tuning a single scale." },
      ],
    },
  },
};
