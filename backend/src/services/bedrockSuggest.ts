import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';

const client = new BedrockRuntimeClient({});

export type FitStatus = 'fits' | 'caution' | 'conflict';
export type EvidenceStrength = 'strong' | 'moderate' | 'weak';

export interface GroundedFact {
  label: string;
  status: FitStatus;
  detail: string;
  evidenceStrength: EvidenceStrength;
}

/** Never a full `Recipe` — no ingredients/instructions cross this
 * boundary, same "backend sees only what it needs" posture as Phase 7's
 * `ExplanationRequest`. */
export interface SuggestionCandidate {
  id: string;
  name: string;
  mealType: string;
  description: string;
  facts: GroundedFact[];
  timeBand: string;
  equipment: string[];
}

export interface MealSuggestionRequest {
  query: string;
  candidates: SuggestionCandidate[];
}

export interface MealSuggestionPick {
  recipeId: string;
  reason: string;
}

/**
 * Same core safety boundary as `bedrockExplain.ts`'s SYSTEM_PROMPT
 * (narrate, never diagnose/prescribe), extended with the selection-specific
 * rule this phase's own acceptance criterion requires: never a recipe
 * outside the given candidate list. Forcing the `select_recipes` tool
 * (via `tool_choice`) gets a structured, directly-validatable response
 * instead of parsing free text for recipe ids/names.
 */
const SYSTEM_PROMPT = `You are a plain-language meal-suggestion narrator for a lifestyle-support app. Stay strictly in that lifestyle-support register at all times.
Rules:
- Choose only from the candidate recipes listed in the request, by their exact id. Never invent a recipe or an id not listed.
- Pick 1 to 3 candidates that best match the user's request.
- For each pick, write one short, plain, conversational sentence referencing only the facts given for that recipe. Do not introduce a number, food, or fact absent from them.
- Present every statement as narration of already-tracked data, not a clinical determination, and do not suggest any change related to medication.
- For any fact tagged weak evidence, hedge the language (e.g. "some evidence suggests...") rather than stating it definitively.
- You must call the select_recipes tool exactly once with your picks.`;

function formatCandidate(candidate: SuggestionCandidate): string {
  const factLines = candidate.facts.length
    ? candidate.facts
        .map(
          (f) =>
            `    - ${f.label}: ${f.status}${f.evidenceStrength === 'weak' ? ' (evidence: weak/adjunct)' : ''} — ${f.detail}`,
        )
        .join('\n')
    : '    (no condition facts available)';

  return [
    `- id: ${candidate.id}`,
    `  name: ${candidate.name}`,
    `  meal type: ${candidate.mealType}`,
    `  description: ${candidate.description}`,
    `  time to make: ${candidate.timeBand}`,
    `  equipment: ${candidate.equipment.join(', ') || 'none listed'}`,
    `  facts:`,
    factLines,
  ].join('\n');
}

function buildUserMessage(request: MealSuggestionRequest): string {
  return `User's request: "${request.query}"\n\nCandidate recipes (already pre-filtered by a separate deterministic system for condition-fit and food preferences):\n\n${request.candidates
    .map(formatCandidate)
    .join('\n\n')}`;
}

const SELECT_RECIPES_TOOL = {
  name: 'select_recipes',
  description: 'Submit the chosen recipe picks with a short narration for each.',
  input_schema: {
    type: 'object',
    properties: {
      picks: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            recipeId: { type: 'string', description: 'Must exactly match one of the candidate ids given.' },
            reason: { type: 'string', description: 'One short, plain, conversational sentence.' },
          },
          required: ['recipeId', 'reason'],
        },
      },
    },
    required: ['picks'],
  },
};

export interface BedrockSuggestConfig {
  modelId: string;
  guardrailId: string;
  guardrailVersion: string;
}

export async function suggestWithBedrock(
  request: MealSuggestionRequest,
  config: BedrockSuggestConfig,
): Promise<MealSuggestionPick[]> {
  if (request.candidates.length === 0) {
    return [];
  }

  const body = {
    anthropic_version: 'bedrock-2023-05-31',
    max_tokens: 500,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserMessage(request) }],
    tools: [SELECT_RECIPES_TOOL],
    tool_choice: { type: 'tool', name: 'select_recipes' },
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
  let responseBody: {
    content?: { type: string; input?: { picks?: unknown } }[];
    'amazon-bedrock-guardrailAction'?: string;
  };
  try {
    const decoded: unknown = JSON.parse(new TextDecoder().decode(response.body));
    if (typeof decoded !== 'object' || decoded === null) {
      throw new Error('not an object');
    }
    responseBody = decoded as typeof responseBody;
  } catch {
    throw new Error('Bedrock response was not in the expected shape');
  }

  // Same reasoning as bedrockExplain.ts: a guardrail intervention returns
  // 200 with substituted content, not a thrown error — must be checked
  // explicitly rather than assumed absent.
  if (responseBody['amazon-bedrock-guardrailAction'] === 'INTERVENED') {
    throw new Error('Guardrail intervened on this request');
  }

  const toolUseBlock = responseBody.content?.find((block) => block.type === 'tool_use');
  const picks = toolUseBlock?.input?.picks;
  if (!Array.isArray(picks)) {
    throw new Error('Bedrock response contained no valid recipe picks');
  }

  // Server-side half of this phase's two-layer grounding check (the client
  // repeats this check independently — see engine/recipeGroundingCheck.ts —
  // same "two independent safety nets" posture as Phase 7's guardrail +
  // client grounding check). Any pick outside the exact candidate list
  // this request sent throws, rather than being dropped or substituted.
  const candidateIds = new Set(request.candidates.map((c) => c.id));
  const validated: MealSuggestionPick[] = [];
  for (const pick of picks) {
    const record = pick as Record<string, unknown>;
    if (typeof record?.recipeId !== 'string' || typeof record?.reason !== 'string') {
      throw new Error('Bedrock response contained a malformed pick');
    }
    if (!candidateIds.has(record.recipeId)) {
      throw new Error('Bedrock response picked a recipe id outside the candidate list');
    }
    validated.push({ recipeId: record.recipeId, reason: record.reason });
  }

  return validated;
}
