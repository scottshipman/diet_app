jest.mock('../signedFetch', () => ({
  signedPost: jest.fn(),
}));

import { signedPost } from '../signedFetch';
import { RealExplanationProvider } from '../RealExplanationProvider';
import type { ExplanationRequest } from '../../ExplanationProvider';

const mockedSignedPost = signedPost as jest.Mock;

describe('RealExplanationProvider', () => {
  let provider: RealExplanationProvider;
  const request: ExplanationRequest = {
    kind: 'recipe_fit',
    facts: [{ label: 'Hypertension', status: 'caution', detail: '68% of your 2,300mg sodium limit', evidenceStrength: 'strong' }],
  };

  beforeEach(() => {
    provider = new RealExplanationProvider();
    mockedSignedPost.mockReset();
  });

  it('returns the explanation text when the response is grounded', async () => {
    mockedSignedPost.mockResolvedValue({
      ok: true,
      json: async () => ({ explanation: 'This is 68% of your sodium limit.' }),
    });

    const result = await provider.explain(request);

    expect(result).toBe('This is 68% of your sodium limit.');
    expect(mockedSignedPost).toHaveBeenCalledWith('/explain', request);
  });

  it('caches results per unique request (does not re-call signedPost)', async () => {
    mockedSignedPost.mockResolvedValue({
      ok: true,
      json: async () => ({ explanation: 'This is 68% of your sodium limit.' }),
    });

    await provider.explain(request);
    await provider.explain(request);

    expect(mockedSignedPost).toHaveBeenCalledTimes(1);
  });

  it('throws on a non-OK response rather than fabricating an explanation', async () => {
    mockedSignedPost.mockResolvedValue({ ok: false, status: 502 });

    await expect(provider.explain(request)).rejects.toThrow('Explanation request failed: 502');
  });

  it('throws when the response cites a number not present in the input facts', async () => {
    mockedSignedPost.mockResolvedValue({
      ok: true,
      json: async () => ({ explanation: 'This is 95% of your sodium limit.' }),
    });

    await expect(provider.explain(request)).rejects.toThrow('grounding check');
  });

  it('throws on a malformed response shape rather than crashing on undefined', async () => {
    mockedSignedPost.mockResolvedValue({
      ok: true,
      json: async () => ({ notExplanation: 123 }),
    });

    await expect(provider.explain(request)).rejects.toThrow('not in the expected shape');
  });

  it('does not cache a response that fails the grounding check', async () => {
    mockedSignedPost
      .mockResolvedValueOnce({ ok: true, json: async () => ({ explanation: 'This is 95% of your sodium limit.' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ explanation: 'This is 68% of your sodium limit.' }) });

    await expect(provider.explain(request)).rejects.toThrow();
    const result = await provider.explain(request);

    expect(result).toBe('This is 68% of your sodium limit.');
    expect(mockedSignedPost).toHaveBeenCalledTimes(2);
  });
});
