// @swc/jest (unlike babel-jest) doesn't hoist-allowlist `mock`-prefixed
// outer-scope references inside a jest.mock factory, so the send spy is
// created *inside* the factory and re-exported for tests to grab, rather
// than declared as an outer const the factory closes over.
jest.mock('@aws-sdk/client-bedrock-runtime', () => {
  const send = jest.fn();
  return {
    BedrockRuntimeClient: jest.fn().mockImplementation(() => ({ send })),
    InvokeModelCommand: jest.fn().mockImplementation((input) => ({ __type: 'InvokeModel', input })),
    __mockSend: send,
  };
});

import { explainWithBedrock, type ExplanationRequest } from '../bedrockExplain';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const mockSend: jest.Mock = require('@aws-sdk/client-bedrock-runtime').__mockSend;

const CONFIG = { modelId: 'us.anthropic.claude-haiku-4-5-20251001-v1:0', guardrailId: 'gr-123', guardrailVersion: 'DRAFT' };

function mockBedrockResponse(text: string) {
  mockSend.mockResolvedValue({
    body: new TextEncoder().encode(JSON.stringify({ content: [{ type: 'text', text }] })),
  });
}

describe('explainWithBedrock', () => {
  beforeEach(() => {
    mockSend.mockReset();
  });

  it('passes modelId, guardrailIdentifier, and guardrailVersion to InvokeModelCommand', async () => {
    mockBedrockResponse('This fits your sodium limit.');
    const request: ExplanationRequest = {
      kind: 'recipe_fit',
      facts: [{ label: 'Hypertension', status: 'fits', detail: '400mg of your 2,300mg sodium limit', evidenceStrength: 'strong' }],
    };

    await explainWithBedrock(request, CONFIG);

    const [command] = mockSend.mock.calls[0];
    expect(command.input.modelId).toBe(CONFIG.modelId);
    expect(command.input.guardrailIdentifier).toBe(CONFIG.guardrailId);
    expect(command.input.guardrailVersion).toBe(CONFIG.guardrailVersion);
  });

  it('includes every fact in the prompt body sent to Bedrock', async () => {
    mockBedrockResponse('narration');
    const request: ExplanationRequest = {
      kind: 'tracker_recap',
      periodLabel: 'today',
      facts: [
        { label: 'Hypertension', status: 'caution', detail: '68% of your daily sodium limit', evidenceStrength: 'strong' },
        { label: 'ADHD', status: 'fits', detail: 'omega-3 intake meets target', evidenceStrength: 'weak' },
      ],
    };

    await explainWithBedrock(request, CONFIG);

    const [command] = mockSend.mock.calls[0];
    const body = JSON.parse(new TextDecoder().decode(command.input.body));
    const userMessage = body.messages[0].content as string;
    expect(userMessage).toContain('68% of your daily sodium limit');
    expect(userMessage).toContain('omega-3 intake meets target');
    expect(userMessage).toContain('today');
  });

  it('hedges nothing in the prompt construction itself but flags weak evidence for the model to hedge', async () => {
    mockBedrockResponse('narration');
    const request: ExplanationRequest = {
      kind: 'recipe_fit',
      facts: [{ label: 'ADHD', status: 'caution', detail: 'contains artificial dyes', evidenceStrength: 'weak' }],
    };

    await explainWithBedrock(request, CONFIG);

    const [command] = mockSend.mock.calls[0];
    const body = JSON.parse(new TextDecoder().decode(command.input.body));
    expect(body.system).toContain('hedge');
    expect((body.messages[0].content as string)).toContain('weak/adjunct');
  });

  it('returns the trimmed text content from the response', async () => {
    mockBedrockResponse('  This fits your sodium limit.  ');

    const result = await explainWithBedrock(
      { kind: 'recipe_fit', facts: [] },
      CONFIG,
    );

    expect(result).toBe('This fits your sodium limit.');
  });

  it('throws a clear error when the response body is not valid JSON (API version drift)', async () => {
    mockSend.mockResolvedValue({ body: new TextEncoder().encode('not json') });

    await expect(explainWithBedrock({ kind: 'recipe_fit', facts: [] }, CONFIG)).rejects.toThrow(
      'Bedrock response was not in the expected shape',
    );
  });

  it('throws a clear error when the response body is valid JSON but not an object', async () => {
    mockSend.mockResolvedValue({ body: new TextEncoder().encode(JSON.stringify('a bare string')) });

    await expect(explainWithBedrock({ kind: 'recipe_fit', facts: [] }, CONFIG)).rejects.toThrow(
      'Bedrock response was not in the expected shape',
    );
  });

  it('throws when the response has no text content', async () => {
    mockSend.mockResolvedValue({
      body: new TextEncoder().encode(JSON.stringify({ content: [] })),
    });

    await expect(explainWithBedrock({ kind: 'recipe_fit', facts: [] }, CONFIG)).rejects.toThrow(
      'Bedrock response contained no text content',
    );
  });

  it('throws when the guardrail intervened, rather than returning its refusal text as a real explanation', async () => {
    mockSend.mockResolvedValue({
      body: new TextEncoder().encode(
        JSON.stringify({
          content: [{ type: 'text', text: "I can't help with that request." }],
          'amazon-bedrock-guardrailAction': 'INTERVENED',
        }),
      ),
    });

    await expect(
      explainWithBedrock(
        { kind: 'recipe_fit', facts: [{ label: 'Hypertension', status: 'caution', detail: '68%', evidenceStrength: 'strong' }] },
        CONFIG,
      ),
    ).rejects.toThrow('Guardrail intervened');
  });

  it('handles an empty facts array without throwing (asks for an encouragement message)', async () => {
    mockBedrockResponse('Add your conditions to get started.');

    const result = await explainWithBedrock({ kind: 'recipe_fit', facts: [] }, CONFIG);

    expect(result).toBe('Add your conditions to get started.');
    const [command] = mockSend.mock.calls[0];
    const body = JSON.parse(new TextDecoder().decode(command.input.body));
    expect((body.messages[0].content as string)).toContain('No facts are available');
  });
});
