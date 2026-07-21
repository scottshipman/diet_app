/**
 * Phase 8's equivalent of `groundingCheck.ts` — same "trust nothing the
 * model says, verify it against exactly what was sent" posture, applied to
 * recipe identity instead of numeric claims. Satisfies the phase's own
 * acceptance criterion directly: "conversational responses only ever
 * surface recipes that exist in the Phase 4 corpus, never a fabricated
 * one." A model response naming an id outside the candidate set this
 * request actually sent is treated as a failure, not silently dropped or
 * substituted — same all-or-nothing strictness `isGrounded` uses.
 */
export function isRecipeSelectionGrounded(pickedRecipeIds: string[], candidateRecipeIds: string[]): boolean {
  const allowed = new Set(candidateRecipeIds);
  return pickedRecipeIds.every((id) => allowed.has(id));
}
