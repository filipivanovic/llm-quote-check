import { describe, expect, it } from "vitest";
import { checkQuotes, createIndex, findQuote, isQuoteInSource } from "./index.js";

const contract =
  "This Agreement shall be governed by the laws of the State of New York.\n" +
  "Either party may terminate this Agreement upon ninety (90) days' written notice.\n\n" +
  "The Supplier’s total liability shall not exceed the fees paid in the prior twelve (12) months.";

describe("findQuote", () => {
  it("finds an exact quote and returns its location and text", () => {
    const m = findQuote(contract, "governed by the laws of the State of New York.");
    expect(m).not.toBeNull();
    expect(m!.text).toBe("governed by the laws of the State of New York.");
    expect(contract.slice(m!.start, m!.end)).toBe(m!.text);
  });

  it("ignores case, line breaks, extra spaces and curly quotes", () => {
    const m = findQuote(contract, "EITHER PARTY may terminate   this Agreement upon ninety (90) days’ written notice");
    expect(m?.text).toBe("Either party may terminate this Agreement upon ninety (90) days' written notice");
  });

  it("matches straight quotes in the quote against curly quotes in the source", () => {
    expect(isQuoteInSource(contract, "The Supplier's total liability shall not exceed")).toBe(true);
  });

  it("treats en and em dashes as hyphens", () => {
    expect(isQuoteInSource("Payment is due net-30 from invoice date.", "due net–30 from invoice")).toBe(true);
  });

  it("matches across a line break", () => {
    const m = findQuote(contract, "State of New York. Either party may terminate");
    expect(m?.text).toBe("State of New York.\nEither party may terminate");
  });

  it("accepts a quote shortened with an ellipsis when the pieces are in order", () => {
    for (const q of [
      "This Agreement shall be governed ... State of New York",
      "This Agreement shall be governed … State of New York",
      "This Agreement shall be governed [...] State of New York",
      "This Agreement shall be governed [ . . . ] State of New York",
    ]) {
      expect(findQuote(contract, q)?.text).toBe(
        "This Agreement shall be governed by the laws of the State of New York",
      );
    }
  });

  it("rejects pieces out of order", () => {
    expect(findQuote(contract, "State of New York ... This Agreement shall be governed")).toBeNull();
  });

  it("rejects pieces too far apart", () => {
    const far = "The first sentence is here. " + "filler ".repeat(200) + "The last sentence is here.";
    expect(findQuote(far, "The first sentence ... The last sentence")).not.toBeNull();
    expect(findQuote(far, "The first sentence ... The last sentence", { maxGap: 100 })).toBeNull();
  });

  it("finds a full match even when the first piece appears earlier without the rest", () => {
    const text = "Notice: see below. Later: Notice shall be given in writing to the address above.";
    expect(findQuote(text, "Notice ... given in writing")?.text).toBe("Notice: see below. Later: Notice shall be given in writing");
    expect(findQuote(text, "Notice shall ... in writing")?.text).toBe("Notice shall be given in writing");
  });

  it("rejects paraphrases", () => {
    expect(findQuote(contract, "governed by the laws of Delaware")).toBeNull();
    expect(findQuote(contract, "either party can end the agreement with 90 days notice")).toBeNull();
  });

  it("rejects quotes that are too short to trust, unless minLength is lowered", () => {
    expect(findQuote(contract, "New York")).toBeNull();
    expect(findQuote(contract, "New York", { minLength: 5 })?.text).toBe("New York");
  });

  it("rejects empty quotes", () => {
    expect(findQuote(contract, "")).toBeNull();
    expect(findQuote(contract, "   ...   ")).toBeNull();
  });

  it("keeps offsets right when a character lowercases to two characters", () => {
    const text = "İSTANBUL office: the parties agree to meet quarterly.";
    const m = findQuote(text, "the parties agree to meet quarterly");
    expect(m?.text).toBe("the parties agree to meet quarterly");
    expect(text.slice(m!.start, m!.end)).toBe(m!.text);
  });
});

describe("checkQuotes", () => {
  it("checks many quotes against one index", () => {
    const index = createIndex(contract);
    const results = checkQuotes(index, [
      "terminate this Agreement upon ninety (90) days' written notice",
      "liability is unlimited for gross negligence",
    ]);
    expect(results.map((r) => r.match !== null)).toEqual([true, false]);
    expect(results[0]!.quote).toBe("terminate this Agreement upon ninety (90) days' written notice");
  });
});

describe("createIndex", () => {
  it("collapses whitespace and keeps a map to the original offsets", () => {
    const source = "  Hello\n\n   World  ";
    const index = createIndex(source);
    expect(index.text).toBe("hello world");
    expect(index.map).toHaveLength(index.text.length);
    expect(source[index.map[6]!]).toBe("W");
  });
});
