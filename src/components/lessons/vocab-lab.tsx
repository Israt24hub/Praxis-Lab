"use client";

import { useEffect, useMemo, useState } from "react";

import { type BpeModel } from "@/lib/bpe";
import { cx } from "@/lib/cx";
import { polaritySplit, type PolarityData } from "@/lib/text-classifier";
import { CREDITS, learnPolarityBpe, loadPolarity } from "@/lib/text-data";
import { words } from "@/lib/text";
import { bpeTokens } from "@/lib/tokenizers";
import { buildVocab, coverage, encode, padBatch, PAD, SPECIALS, UNK } from "@/lib/vocab";

import { Checkbox, pct, Segmented, Stats, StepSlider, Verdict } from "./lab-ui";
import { LoadStatus, TextCredit, TokenChips, useLoaded } from "./use-text-data";

/*
 * "Vocabulary and token IDs": build a word vocabulary from the training sentences, see how much of
 * the test text it cannot spell, encode a sentence into IDs, and pad a batch with a mask.
 */

const MIN_FREQ = [1, 2, 3, 5, 10, 20];
const MAX_LEN = [4, 6, 8, 12, 16];
const BATCH_EXTRA = ["a gripping , funny film .", "the plot is thin but the acting is superb and the music lingers ."];

function Lab({ d }: { d: PolarityData }) {
  const [mfIdx, setMfIdx] = useState(1);
  const [leak, setLeak] = useState(false);
  const [text, setText] = useState("The cinematographer's work is breathtaking, but the script is dreadful.");
  const [specials, setSpecials] = useState(true);
  const [side, setSide] = useState<"right" | "left">("right");
  const [cutFrom, setCutFrom] = useState<"right" | "left">("right");
  const [lenIdx, setLenIdx] = useState(3);
  const [bpe, setBpe] = useState<BpeModel | null>(null);

  useEffect(() => {
    let live = true;
    learnPolarityBpe(d).then((m) => live && setBpe(m));
    return () => {
      live = false;
    };
  }, [d]);

  const { trainTok, testTok } = useMemo(() => {
    const { train, test } = polaritySplit(d);
    return { trainTok: train.map((i) => words(d.sentences[i])), testTok: test.map((i) => words(d.sentences[i])) };
  }, [d]);
  const minFreq = MIN_FREQ[mfIdx];
  const vocab = useMemo(() => buildVocab(leak ? [...trainTok, ...testTok] : trainTok, minFreq), [trainTok, testTok, leak, minFreq]);
  const cov = useMemo(() => coverage(vocab, testTok), [vocab, testTok]);

  const toks = words(text.toLowerCase());
  const ids = encode(toks, vocab, { bos: specials, eos: specials });
  const shown = specials ? [SPECIALS[2], ...toks, SPECIALS[3]] : toks;
  const pieces = bpe ? bpeTokens(text, bpe) : null;

  const batchSeqs = [text.toLowerCase(), ...BATCH_EXTRA].map((s) => encode(words(s), vocab, { bos: specials, eos: specials }));
  const maxLen = MAX_LEN[lenIdx];
  const batch = padBatch(batchSeqs, { maxLength: maxLen, side, truncateFrom: cutFrom });

  return (
    <div className="@container space-y-10">
      <section className="space-y-4" aria-labelledby="voc-a">
        <h3 id="voc-a" className="text-lg font-semibold">
          1. Build a vocabulary from the training sentences
        </h3>
        <div className="space-y-4 rounded-panel border border-line bg-surface p-4 sm:p-5">
          <StepSlider
            label="Keep words seen at least this many times"
            values={MIN_FREQ}
            index={mfIdx}
            onChange={setMfIdx}
            help="Rarer words are left out and become [UNK]."
          />
          <Checkbox
            checked={leak}
            onChange={setLeak}
            label="Also count the test sentences when building it"
            help="A leak: the vocabulary would then know words it can only have learned from the test set."
          />
        </div>
        <Stats
          items={[
            ["Vocabulary size (4 special tokens included)", vocab.itos.length.toLocaleString("en")],
            ["Test tokens that are [UNK]", pct(cov.rate, 2)],
            ["Test sentences with an [UNK]", pct(cov.sentenceRate)],
          ]}
        />
        {leak ? (
          <Verdict tone="bad" title="Leakage: the test set looks fully covered">
            With the test sentences counted, every test word is in the vocabulary{minFreq > 1 ? " if it is frequent enough overall" : ""}. That is not
            what new text will look like; build the vocabulary from the training split only.
          </Verdict>
        ) : (
          <p className="text-sm text-fg-muted">
            Most common test words the vocabulary is missing: {cov.topMissing.map(([w, n]) => `${w} (${n})`).join(", ")}.
          </p>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="voc-b">
        <h3 id="voc-b" className="text-lg font-semibold">
          2. Turn a sentence into IDs
        </h3>
        <div className="space-y-3 rounded-panel border border-line bg-surface p-4 sm:p-5">
          <label htmlFor="voc-text" className="block text-sm font-semibold">
            Sentence (lowercased, split into words)
          </label>
          <input
            id="voc-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-control border border-line-strong bg-surface p-2 font-mono text-sm"
          />
          <Checkbox checked={specials} onChange={setSpecials} label="Add [BOS] and [EOS]" help="Markers for the beginning and end of the sequence." />
        </div>
        <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="Each token and its ID">
          <table className="border-collapse font-mono text-sm">
            <caption className="sr-only">Each token and its ID</caption>
            <tbody>
              <tr>
                <th scope="row" className="px-3 py-2 text-left font-sans font-semibold">
                  Token
                </th>
                {shown.map((t, i) => (
                  <td key={i} className={cx("border-l border-line px-2 py-2", ids[i] === UNK && "text-danger")}>
                    {t}
                  </td>
                ))}
              </tr>
              <tr className="border-t border-line">
                <th scope="row" className="px-3 py-2 text-left font-sans font-semibold">
                  ID
                </th>
                {ids.map((id, i) => (
                  <td key={i} className={cx("border-l border-line px-2 py-2 tabular-nums", id === UNK && "font-semibold text-danger")}>
                    {id}
                    {id === UNK ? <span className="sr-only"> (unknown)</span> : null}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-sm text-fg-muted">
          {ids.filter((i) => i === UNK).length} of {toks.length} words are unknown (ID {UNK}, shown in red): the model sees them all as the same token.
        </p>
        {pieces ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold">The same sentence as BPE pieces learned from the same training sentences</p>
            <TokenChips tokens={pieces} label="BPE pieces" />
            <p className="text-sm text-fg-muted">
              {pieces.length} pieces and none of them unknown: a rare word is spelled from smaller pieces instead of being thrown away.
            </p>
          </div>
        ) : (
          <p role="status" className="text-sm text-fg-muted">
            Learning BPE pieces from the training sentences…
          </p>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="voc-c">
        <h3 id="voc-c" className="text-lg font-semibold">
          3. Pad a batch to one length
        </h3>
        <div className="grid gap-4 rounded-panel border border-line bg-surface p-4 sm:p-5 @2xl:grid-cols-3">
          <StepSlider label="Maximum length" values={MAX_LEN} index={lenIdx} onChange={setLenIdx} />
          <Segmented legend="Padding goes" value={side} onChange={setSide} options={[["right", "after"], ["left", "before"]]} />
          <Segmented legend="Too-long sequences lose their" value={cutFrom} onChange={setCutFrom} options={[["right", "end"], ["left", "start"]]} />
        </div>
        <div className="overflow-x-auto rounded-panel border border-line bg-surface" tabIndex={0} role="region" aria-label="Padded batch and attention mask">
          <table className="border-collapse font-mono text-sm tabular-nums">
            <caption className="px-3 pt-3 text-left font-sans font-semibold">
              Batch of {batch.ids.length} sequences, each {batch.length} long ({batch.truncated} cut)
            </caption>
            <tbody>
              {batch.ids.map((row, r) => (
                <tr key={r} className="border-t border-line">
                  <th scope="row" className="px-3 py-2 text-left font-sans font-normal text-fg-muted">
                    IDs {r + 1}
                  </th>
                  {row.map((id, c) => (
                    <td key={c} className={cx("border-l border-line px-2 py-2", id === PAD ? "bg-sunken text-fg-faint" : id === UNK && "text-danger")}>
                      {id}
                    </td>
                  ))}
                  <th scope="row" className="border-l-2 border-line-strong px-3 py-2 text-left font-sans font-normal text-fg-muted">
                    mask
                  </th>
                  {batch.mask[r].map((m, c) => (
                    <td key={c} className={cx("border-l border-line px-2 py-2", !m && "bg-sunken text-fg-faint")}>
                      {m}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-fg-muted">
          Padding is ID {PAD}. The mask is 1 for real tokens and 0 for padding, so the model can ignore the padding when it averages or attends.
        </p>
      </section>
      <TextCredit items={[CREDITS.polarity]} />
    </div>
  );
}

export function VocabLab() {
  const { data, error, retry } = useLoaded(loadPolarity);
  return data ? <Lab d={data} /> : <LoadStatus error={error} retry={retry} what="10,662 movie-review sentences" />;
}
