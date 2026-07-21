import { MockExplanationProvider } from '../MockExplanationProvider';

describe('MockExplanationProvider', () => {
  const provider = new MockExplanationProvider();

  it('references the specific flagged fact, not generic text', async () => {
    const result = await provider.explain({
      kind: 'recipe_fit',
      facts: [{ label: 'Hypertension', status: 'conflict', detail: '120% of your 2,300mg sodium limit', evidenceStrength: 'strong' }],
    });

    expect(result).toContain('Hypertension');
    expect(result).toContain('120% of your 2,300mg sodium limit');
    expect(result).toContain('goes over');
  });

  it('hedges language for weak-evidence facts', async () => {
    const result = await provider.explain({
      kind: 'recipe_fit',
      facts: [{ label: 'ADHD', status: 'caution', detail: 'contains artificial dyes', evidenceStrength: 'weak' }],
    });

    expect(result).toMatch(/^Some evidence suggests/);
  });

  it('prefers a conflict over a caution when both are present', async () => {
    const result = await provider.explain({
      kind: 'recipe_fit',
      facts: [
        { label: 'ADHD', status: 'caution', detail: 'contains artificial dyes', evidenceStrength: 'weak' },
        { label: 'Hypertension', status: 'conflict', detail: '120% of your sodium limit', evidenceStrength: 'strong' },
      ],
    });

    expect(result).toContain('Hypertension');
  });

  it('returns a positive message when every fact fits', async () => {
    const result = await provider.explain({
      kind: 'tracker_recap',
      periodLabel: 'today',
      facts: [{ label: 'Hypertension', status: 'fits', detail: '40% of your sodium limit', evidenceStrength: 'strong' }],
    });

    expect(result).toContain('today');
    expect(result).toContain('within every active condition');
  });

  it('returns an onboarding nudge when there are no facts', async () => {
    const result = await provider.explain({ kind: 'recipe_fit', facts: [] });
    expect(result).toContain('Add your conditions');
  });
});
