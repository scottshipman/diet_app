import type { GroundedFact } from '../providers/ExplanationProvider';

/**
 * The PRD's evaluation-strategy test harness, made real: "100% of numeric
 * claims in LLM output must trace to a value passed into the prompt... via
 * a test harness that flags any LLM-introduced number not present in its
 * input context." This is deliberately strict — a benign incidental number
 * (e.g. "2 conditions") failing this check and falling back to facts-only
 * is a far better failure mode than a fabricated number slipping through,
 * given this app's whole "LLM explains, never calculates" premise.
 *
 * Only digit-based numeric claims are checked (spelled-out numbers like
 * "two" are not extracted) — that's the realistic risk surface for a
 * numeric-claim hallucination, and matches the PRD's own framing ("numeric
 * claims").
 */
export function extractNumbers(text: string): number[] {
  const matches = text.match(/\d[\d,]*\.?\d*/g) ?? [];
  return matches.map((match) => parseFloat(match.replace(/,/g, '')));
}

export function isGrounded(explanationText: string, facts: GroundedFact[]): boolean {
  const allowedNumbers = new Set<number>();
  for (const fact of facts) {
    for (const n of extractNumbers(fact.detail)) {
      allowedNumbers.add(n);
    }
  }

  const outputNumbers = extractNumbers(explanationText);
  return outputNumbers.every((n) => allowedNumbers.has(n));
}
