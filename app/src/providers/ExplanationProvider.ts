import type { EvidenceStrength, FitStatus } from '../engine/types';

/**
 * One grounded fact fed to the LLM narrator — every number in this shape is
 * something the deterministic engine already computed, never something the
 * LLM introduces. This is the entire "grounding" contract: the mock and
 * real ExplanationProvider implementations both narrate from exactly this,
 * and app/src/engine/groundingCheck.ts validates real output never cites a
 * number absent from it.
 */
export interface GroundedFact {
  label: string;
  status: FitStatus;
  detail: string;
  evidenceStrength: EvidenceStrength;
}

export type ExplanationKind = 'recipe_fit' | 'tracker_recap';

export interface ExplanationRequest {
  kind: ExplanationKind;
  /** Tracker only — e.g. "today" | "this week". */
  periodLabel?: string;
  facts: GroundedFact[];
}

/**
 * Bedrock-narration provider, per the architecture doc's provider-interface
 * pattern (NutrientDataProvider/RecipeProvider). The mock implementation
 * (src/providers/mock) is canned-but-fact-referencing text; the real
 * implementation (src/providers/real, Phase 7) calls the Phase 6 backend's
 * /explain route.
 */
export interface ExplanationProvider {
  explain(request: ExplanationRequest): Promise<string>;
}
