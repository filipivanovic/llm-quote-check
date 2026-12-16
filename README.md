# llm-quote-check

Check that a quote an LLM gives you actually appears in the source text, and find where it is so you can highlight it.

When you ask a model to back its answer with quotes from a document, it sometimes changes a word, merges two sentences or makes a quote up. This library checks each quote against the source in code, and returns its exact location in the original string.

- Ignores case, whitespace, line breaks, curly vs straight quotes and dash styles.
- Accepts a quote the model shortened with `...`, `…` or `[...]` when every piece is found in order, close together.
- Rejects paraphrases and quotes too short to trust.
- Returns offsets into your **original** text, ready for highlighting.
- No dependencies, about 3 kB, works in Node and the browser.

It comes from [Contract Review Copilot](https://github.com/filipivanovic/contract-review-copilot), where every quote Claude gives from a contract is checked this way before it is shown. Quotes that are not found are dropped.

## Install

```bash
npm install llm-quote-check
```

## Usage

```ts
import { findQuote } from "llm-quote-check";

const contract = `Either party may terminate this Agreement
upon ninety (90) days’ written notice.`;

findQuote(contract, "either party may terminate this agreement upon ninety (90) days' written notice");
// → { start: 0, end: 79, text: "Either party may terminate this Agreement\nupon ninety (90) days’ written notice" }

findQuote(contract, "Either party may terminate ... written notice");
// → the full span from "Either" to "notice"

findQuote(contract, "either party can end the agreement with 90 days notice");
// → null (paraphrase)
```

### Many quotes, one document

Index the source once and reuse it:

```ts
import { createIndex, checkQuotes } from "llm-quote-check";

const index = createIndex(contract);
const results = checkQuotes(index, modelOutput.quotes);

const verified = results.filter((r) => r.match !== null);
const dropped = results.filter((r) => r.match === null);
```

### Typical pattern with an LLM

1. Ask the model for structured output that includes word-for-word quotes.
2. Run every quote through `findQuote`.
3. Keep the ones that are found and highlight them using `start` and `end`. Drop or flag the rest, and tell the user.

The model is never the last word on what the document says. The code is.

## API

### `findQuote(source, quote, options?)`

Returns `{ start, end, text }` or `null`.

- `source`: the document as a `string`, or a `QuoteIndex` from `createIndex`.
- `quote`: the text to look for.
- If the quote occurs more than once, the first full match is returned.

### `checkQuotes(source, quotes, options?)`

Returns `{ quote, match }[]`, one entry per quote, in order. The source is indexed once.

### `isQuoteInSource(source, quote, options?)`

Returns `true` or `false`.

### `createIndex(source)`

Prepares a source for searching. Use it when you check many quotes against the same document.

### Options

| Option | Default | Meaning |
|---|---|---|
| `minLength` | `12` | Quotes shorter than this (normalized, ellipses removed) are rejected, because short strings match by accident. |
| `maxGap` | `2000` | For quotes shortened with `...`, the most characters allowed between two pieces. |

## What counts as a match

| Source | Quote | Result |
|---|---|---|
| `The Supplier’s total liability` | `the supplier's total liability` | found (case, quote style) |
| `ninety (90)\n   days` | `ninety (90) days` | found (whitespace) |
| `due net–30 from invoice` | `due net-30 from invoice` | found (dash style) |
| `governed by the laws of the State of New York` | `governed ... New York` | found (ellipsis, pieces in order) |
| `governed by the laws of the State of New York` | `New York ... governed` | not found (order) |
| `governed by the laws of the State of New York` | `governed by Delaware law` | not found (paraphrase) |
| `New York` | `New York` | not found (shorter than `minLength`) |

## License

MIT
