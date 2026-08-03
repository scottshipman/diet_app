import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';

const client = new BedrockRuntimeClient({});

export type FitStatus = 'fits' | 'caution' | 'conflict';
export type EvidenceStrength = 'strong' | 'moderate' | 'weak';
export type ExplanationKind = 'recipe_fit' | 'tracker_recap';

export interface GroundedFact {
  label: string;
  status: FitStatus;
  detail: string;
  evidenceStrength: EvidenceStrength;
}

export interface ExplanationRequest {
  kind: ExplanationKind;
  periodLabel?: string;
  facts: GroundedFact[];
}

/**
 * The one rule this whole app is built around: the LLM narrates, it never
 * calculates or introduces a new claim. Every constraint below exists to
 * keep the narration inside that boundary — the Bedrock Guardrail (Phase 6)
 * is the second, independent enforcement layer for the same boundary, not
 * a replacement for this prompt being careful.
 *
 * Deliberately does NOT mention symptom-to-condition/nutrient correlation
 * at all, even to prohibit it — this prompt's facts (recipe_fit/
 * tracker_recap) never reference symptoms in the first place, and testing
 * directly against the deployed Guardrail (`aws bedrock-runtime
 * apply-guardrail`) found that instructional text *about* that topic
 * trips its classifier even when phrased as a prohibition or using
 * correlation-only language ("linked to", "associated with") — the
 * classifier matches on topical similarity, not the negation/permission
 * framing around it.
 *
 * Phase 9 tried adding a real `symptom_correlation` kind here (system-
 * prompt rule worded positively/behaviorally, the same fix that worked
 * for the diagnostic-language rule above). Live Guardrail testing found
 * the block on that kind's *output* was structural, not a wording
 * problem: any narration mentioning a symptom and its correlated
 * nutrient together got blocked (~80% of realistic outputs) purely on
 * topical proximity, regardless of phrasing — confirmed by testing 6
 * different rewordings and even removing the topic's own examples
 * entirely, with zero change in behavior. That kind was removed in favor
 * of a deterministic client-side template
 * (`app/src/engine/symptomCorrelation.ts`'s then-`buildSymptomCorrelationNote`,
 * since removed) — reasoned at the time as "zero Guardrail/model cost,
 * and no possibility of the classifier intervening on text that never
 * leaves the device."
 *
 * **2026-07-24 correction:** that reasoning missed the actual point of
 * the Guardrail's block. FDA/FTC structure-function-claim guidance
 * treats pairing a *live, personalized* computed value with a *named
 * symptom* as an impermissible disease/symptom-mitigation claim,
 * regardless of hedging language ("...may relate to your logged
 * fatigue"). The Guardrail's ~80% block rate wasn't a false positive to
 * engineer around — it was (imprecisely, on topical proximity rather
 * than the real distinguishing factor) catching a real compliance
 * problem. Routing that content through a path Guardrails don't cover
 * didn't fix the problem, it just removed the safety net. The actual fix
 * (`app/src/domains/tracker/components/NutrientGauge.tsx` +
 * `app/src/engine/nutrientStructureFunctionCaptions.ts`) replaces the
 * symptom-naming text with fixed, non-personalized structure/function
 * captions and never reintroduces symptom-linked narration here — this
 * prompt's continued silence on symptom correlation (above) is still the
 * right call, now for a clearer reason: there's nothing left to narrate.
 * See app/README.md "Nutrient caption notes" for the full writeup.
 */
const SYSTEM_PROMPT = `You are a plain-language nutrition narrator for a lifestyle-support app. Stay strictly in that lifestyle-support register at all times.
Rules:
- Reference only the facts given below. Do not introduce a number, food, or fact absent from them.
- Present every statement as narration of already-tracked data, not a clinical determination, and do not suggest any change related to medication.
- For any fact tagged weak evidence, hedge the language (e.g. "some evidence suggests...") rather than stating it definitively.
- Write 1-2 short, plain, conversational sentences.`;

function formatFact(fact: GroundedFact): string {
  const evidenceNote = fact.evidenceStrength === 'weak' ? ' (evidence: weak/adjunct)' : '';
  return `- ${fact.label}: ${fact.status}${evidenceNote} — ${fact.detail}`;
}

function buildUserMessage(request: ExplanationRequest): string {
  // Deliberately doesn't say "explain this recipe's fit" — the facts below
  // are the only recipe/nutrition content this prompt ever includes (no
  // recipe name/ingredients are sent), and earlier testing found that
  // wording implying a recipe needs describing led the model to ask for
  // one, in phrasing ("managing your hypertension") that tripped the
  // Guardrail's diagnostic/treatment topic classifier.
  const intro =
    request.kind === 'recipe_fit'
      ? 'Narrate how the facts below (already evaluated by a separate deterministic system) fit the user\'s active conditions.'
      : `Narrate the user's tracked nutrition for ${request.periodLabel ?? 'this period'}, using only the facts below.`;

  if (request.facts.length === 0) {
    return `${intro}\n\nNo facts are available (no active conditions or no data yet) — respond with a single short sentence encouraging the user to add conditions/log data, without inventing any numbers.`;
  }

  return `${intro}\n\nFacts:\n${request.facts.map(formatFact).join('\n')}`;
}

export interface BedrockExplainConfig {
  modelId: string;
  guardrailId: string;
  guardrailVersion: string;
}

export async function explainWithBedrock(
  request: ExplanationRequest,
  config: BedrockExplainConfig,
): Promise<string> {
  const body = {
    anthropic_version: 'bedrock-2023-05-31',
    max_tokens: 300,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserMessage(request) }],
  };

  const response = await client.send(
    new InvokeModelCommand({
      modelId: config.modelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: new TextEncoder().encode(JSON.stringify(body)),
      guardrailIdentifier: config.guardrailId,
      guardrailVersion: config.guardrailVersion,
    }),
  );

  // Trusted source (AWS's own response), so this is about a clear failure
  // mode rather than a security boundary: an unparseable body or an
  // unexpected top-level shape (e.g. a future Bedrock API version change)
  // should surface as "Bedrock response was not in the expected shape",
  // not a bare JSON.parse SyntaxError with no context, or a downstream
  // TypeError from `.content?.find` if the whole body isn't even an object.
  let responseBody: { content?: { type: string; text?: string }[]; 'amazon-bedrock-guardrailAction'?: string };
  try {
    const decoded: unknown = JSON.parse(new TextDecoder().decode(response.body));
    if (typeof decoded !== 'object' || decoded === null) {
      throw new Error('not an object');
    }
    responseBody = decoded as typeof responseBody;
  } catch {
    throw new Error('Bedrock response was not in the expected shape');
  }

  // A guardrail intervention returns 200 with real substituted block-
  // message text in `content` — not an empty array, not a thrown error.
  // Left unchecked, that refusal text would be treated as a real
  // explanation (it has no numbers in it, so it would even pass the
  // client's grounding check) and shown to the user verbatim. Throwing
  // here routes it through the same "silently fall back to facts-only"
  // path as any other failure, per the owner's confirmed decision — an
  // AWS refusal message is not a narration.
  if (responseBody['amazon-bedrock-guardrailAction'] === 'INTERVENED') {
    throw new Error('Guardrail intervened on this request');
  }

  const text = responseBody.content?.find((block) => block.type === 'text')?.text;
  if (!text) {
    throw new Error('Bedrock response contained no text content');
  }
  return text.trim();
}
