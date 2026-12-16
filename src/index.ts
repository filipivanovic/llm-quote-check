/**
 * llm-quote-check
 *
 * Check that a quote an LLM gives you actually appears in the source text,
 * and find where it is so you can highlight it.
 *
 * Matching ignores case, whitespace, curly vs straight quotes and dash styles.
 * A quote the model shortened with "..." is accepted when every piece is
 * found, in order, close together. Paraphrases are rejected.
 */

/** A located quote. `start` and `end` are offsets into the original source string. */
export interface QuoteMatch {
  start: number;
  end: number;
  /** The exact source text between `start` and `end`. */
  text: string;
}

export interface QuoteOptions {
  /**
   * Quotes shorter than this (after normalization, ellipses removed) are rejected,
   * because short strings match by accident. Default 12.
   */
  minLength?: number;
  /**
   * For quotes shortened with "...", the largest number of normalized characters
   * allowed between two consecutive pieces. Default 2000.
   */
  maxGap?: number;
}

/** A source text prepared for searching. Build it once with `createIndex` and reuse it for many quotes. */
export interface QuoteIndex {
  readonly source: string;
  /** Normalized text that quotes are searched in. */
  readonly text: string;
  /** map[i] = offset in `source` of normalized character i. */
  readonly map: readonly number[];
}

export interface QuoteCheck {
  quote: string;
  /** The location in the source, or null if the quote is not there. */
  match: QuoteMatch | null;
}

const DEFAULT_MIN_LENGTH = 12;
const DEFAULT_MAX_GAP = 2000;

const SINGLE_QUOTES = /[‘’‚‛′`´]/;
const DOUBLE_QUOTES = /[“”„‟″«»]/;
const DASHES = /[‐-―−﹘﹣－]/;
const ELLIPSIS = /\s*(?:\[\s*(?:\.\s*){3}\]|\[…\]|(?:\.\s*){2}\.|…)\s*/;

/** Normalize one character the way quotes and sources are compared. May return more than one character. */
function fold(ch: string): string {
  if (SINGLE_QUOTES.test(ch)) return "'";
  if (DOUBLE_QUOTES.test(ch)) return '"';
  if (DASHES.test(ch)) return "-";
  return ch.toLowerCase();
}

/**
 * Prepare a source text for searching: lowercase, unify quotes and dashes,
 * and collapse all whitespace to single spaces, keeping a map back to the
 * original offsets.
 */
export function createIndex(source: string): QuoteIndex {
  const out: string[] = [];
  const map: number[] = [];
  let lastWasSpace = true;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (/\s/.test(ch)) {
      if (lastWasSpace) continue;
      out.push(" ");
      map.push(i);
      lastWasSpace = true;
      continue;
    }
    lastWasSpace = false;
    // Some characters lowercase to two (e.g. "İ"), so map every output char back to i.
    for (const c of fold(ch)) {
      out.push(c);
      map.push(i);
    }
  }
  while (out.length && out[out.length - 1] === " ") {
    out.pop();
    map.pop();
  }
  return { source, text: out.join(""), map };
}

function normalizedPieces(quote: string): string[] {
  return quote
    .split(ELLIPSIS)
    .map((p) => createIndex(p).text)
    .filter((p) => p.length > 0);
}

/**
 * Find a quote in the source. Returns its location in the original string,
 * or null if it is not there (or is too short to trust).
 *
 * If the quote occurs more than once, the first full match is returned.
 */
export function findQuote(
  source: string | QuoteIndex,
  quote: string,
  options: QuoteOptions = {},
): QuoteMatch | null {
  const index = typeof source === "string" ? createIndex(source) : source;
  const minLength = options.minLength ?? DEFAULT_MIN_LENGTH;
  const maxGap = options.maxGap ?? DEFAULT_MAX_GAP;

  const pieces = normalizedPieces(quote);
  if (pieces.length === 0 || pieces.join("").length < minLength) return null;

  // Try each occurrence of the first piece, so an early partial match
  // doesn't hide a later full one.
  let first = index.text.indexOf(pieces[0]!);
  while (first !== -1) {
    let end = first + pieces[0]!.length;
    let ok = true;
    for (let p = 1; p < pieces.length; p++) {
      const at = index.text.indexOf(pieces[p]!, end);
      if (at === -1 || at - end > maxGap) {
        ok = false;
        break;
      }
      end = at + pieces[p]!.length;
    }
    if (ok) {
      const start = index.map[first]!;
      const stop = index.map[end - 1]! + 1;
      return { start, end: stop, text: index.source.slice(start, stop) };
    }
    if (pieces.length === 1) break;
    first = index.text.indexOf(pieces[0]!, first + 1);
  }
  return null;
}

/** Check many quotes against one source. The source is indexed once. */
export function checkQuotes(
  source: string | QuoteIndex,
  quotes: readonly string[],
  options: QuoteOptions = {},
): QuoteCheck[] {
  const index = typeof source === "string" ? createIndex(source) : source;
  return quotes.map((quote) => ({ quote, match: findQuote(index, quote, options) }));
}

/** True if the quote appears in the source. Shorthand for `findQuote(...) !== null`. */
export function isQuoteInSource(source: string | QuoteIndex, quote: string, options: QuoteOptions = {}): boolean {
  return findQuote(source, quote, options) !== null;
}
