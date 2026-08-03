// See bedrockExplain.test.ts for why the send spy is created inside the
// jest.mock factory rather than referenced from an outer const under
// @swc/jest.
jest.mock('@aws-sdk/client-bedrock-runtime', () => {
  const send = jest.fn();
  return {
    BedrockRuntimeClient: jest.fn().mockImplementation(() => ({ send })),
    InvokeModelCommand: jest.fn().mockImplementation((input) => ({ __type: 'InvokeModel', input })),
    __mockSend: send,
  };
});

import { suggestWithBedrock, type MealSuggestionRequest } from '../bedrockSuggest';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const mockSend: jest.Mock = require('@aws-sdk/client-bedrock-runtime').__mockSend;

const CONFIG = { modelId: 'us.anthropic.claude-haiku-4-5-20251001-v1:0', guardrailId: 'gr-123', guardrailVersion: 'DRAFT' };

const REQUEST: MealSuggestionRequest = {
  query: 'something for dinner that will not blow my sodium budget',
  candidates: [
    {
      id: 'low-sodium-chicken-soup',
      name: 'Low-Sodium Chicken Soup',
      mealType: 'lunch',
      description: 'Homemade chicken soup with no added salt.',
      facts: [{ label: 'Hypertension', status: 'fits', detail: '10% of your sodium limit', evidenceStrength: 'strong' }],
      timeBand: '30_to_60',
      equipment: ['stovetop'],
    },
    {
      id: 'homestyle-miso-ramen-bowl',
      name: 'Homestyle Miso Ramen Bowl',
      mealType: 'dinner',
      description: 'Miso broth ramen with chicken.',
      facts: [{ label: 'Hypertension', status: 'conflict', detail: '113% of your sodium limit', evidenceStrength: 'strong' }],
      timeBand: '15_to_30',
      equipment: ['stovetop'],
    },
  ],
};

function mockToolUseResponse(picks: unknown) {
  mockSend.mockResolvedValue({
    body: new TextEncoder().encode(
      JSON.stringify({ content: [{ type: 'tool_use', name: 'select_recipes', input: { picks } }] }),
    ),
  });
}

describe('suggestWithBedrock', () => {
  beforeEach(() => {
    mockSend.mockReset();
  });

  it('returns [] without calling Bedrock when there are no candidates', async () => {
    const result = await suggestWithBedrock({ query: 'anything', candidates: [] }, CONFIG);
    expect(result).toEqual([]);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('passes modelId, guardrailIdentifier, guardrailVersion, and a forced tool_choice', async () => {
    mockToolUseResponse([{ recipeId: 'low-sodium-chicken-soup', reason: 'Low in sodium.' }]);

    await suggestWithBedrock(REQUEST, CONFIG);

    const [command] = mockSend.mock.calls[0];
    expect(command.input.modelId).toBe(CONFIG.modelId);
    expect(command.input.guardrailIdentifier).toBe(CONFIG.guardrailId);
    expect(command.input.guardrailVersion).toBe(CONFIG.guardrailVersion);

    const body = JSON.parse(new TextDecoder().decode(command.input.body));
    expect(body.tool_choice).toEqual({ type: 'tool', name: 'select_recipes' });
    expect(body.messages[0].content).toContain('low-sodium-chicken-soup');
    expect(body.messages[0].content).toContain('10% of your sodium limit');
  });

  it('returns validated picks when every recipe id is within the candidate list', async () => {
    mockToolUseResponse([{ recipeId: 'low-sodium-chicken-soup', reason: 'Low in sodium.' }]);

    const result = await suggestWithBedrock(REQUEST, CONFIG);

    expect(result).toEqual([{ recipeId: 'low-sodium-chicken-soup', reason: 'Low in sodium.' }]);
  });

  it('throws when a pick names a recipe id outside the candidate list, rather than fabricating one', async () => {
    mockToolUseResponse([{ recipeId: 'a-recipe-that-does-not-exist', reason: 'Fabricated.' }]);

    await expect(suggestWithBedrock(REQUEST, CONFIG)).rejects.toThrow('outside the candidate list');
  });

  it('throws when the guardrail intervened', async () => {
    mockSend.mockResolvedValue({
      body: new TextEncoder().encode(
        JSON.stringify({
          content: [{ type: 'text', text: "I can't help with that request." }],
          'amazon-bedrock-guardrailAction': 'INTERVENED',
        }),
      ),
    });

    await expect(suggestWithBedrock(REQUEST, CONFIG)).rejects.toThrow('Guardrail intervened');
  });

  it('throws when the response contains no tool_use content', async () => {
    mockSend.mockResolvedValue({
      body: new TextEncoder().encode(JSON.stringify({ content: [{ type: 'text', text: 'no tool use here' }] })),
    });

    await expect(suggestWithBedrock(REQUEST, CONFIG)).rejects.toThrow('no valid recipe picks');
  });

  it('throws on a malformed pick (missing reason)', async () => {
    mockToolUseResponse([{ recipeId: 'low-sodium-chicken-soup' }]);

    await expect(suggestWithBedrock(REQUEST, CONFIG)).rejects.toThrow('malformed pick');
  });

  it('throws a clear error when the response body is not valid JSON (API version drift)', async () => {
    mockSend.mockResolvedValue({ body: new TextEncoder().encode('not json') });

    await expect(suggestWithBedrock(REQUEST, CONFIG)).rejects.toThrow('Bedrock response was not in the expected shape');
  });

  it('throws a clear error when the response body is valid JSON but not an object', async () => {
    mockSend.mockResolvedValue({ body: new TextEncoder().encode(JSON.stringify(42)) });

    await expect(suggestWithBedrock(REQUEST, CONFIG)).rejects.toThrow('Bedrock response was not in the expected shape');
  });
});
