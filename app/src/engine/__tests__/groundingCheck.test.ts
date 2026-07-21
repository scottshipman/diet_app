import { extractNumbers, isGrounded } from '../groundingCheck';
import type { GroundedFact } from '../../providers/ExplanationProvider';

describe('extractNumbers', () => {
  it('extracts plain integers and decimals', () => {
    expect(extractNumbers('68% of your 2300mg limit, 4.5g fiber')).toEqual([68, 2300, 4.5]);
  });

  it('strips thousands-separator commas', () => {
    expect(extractNumbers('You have 1,800mg of sodium')).toEqual([1800]);
  });

  it('returns an empty array when there are no numbers', () => {
    expect(extractNumbers('This fits within all your thresholds.')).toEqual([]);
  });
});

describe('isGrounded', () => {
  const facts: GroundedFact[] = [
    { label: 'Hypertension', status: 'caution', detail: '68% of your 2,300mg daily sodium limit', evidenceStrength: 'strong' },
    { label: 'ADHD', status: 'fits', detail: 'omega-3 intake at 1.2g', evidenceStrength: 'weak' },
  ];

  it('accepts output that only cites numbers present in the facts', () => {
    expect(isGrounded('This is 68% of your sodium limit today.', facts)).toBe(true);
  });

  it('accepts output that cites numbers formatted differently but numerically equal', () => {
    expect(isGrounded('That is 2300mg of sodium.', facts)).toBe(true);
  });

  it('rejects output that introduces a number absent from the facts', () => {
    expect(isGrounded('This is 85% of your sodium limit today.', facts)).toBe(false);
  });

  it('rejects output introducing an entirely fabricated statistic', () => {
    expect(isGrounded('Studies show 90% of people with hypertension improve.', facts)).toBe(false);
  });

  it('accepts output with no numeric claims at all', () => {
    expect(isGrounded('This fits well within your active thresholds.', facts)).toBe(true);
  });

  it('accepts output with zero facts and zero numbers', () => {
    expect(isGrounded('Add your conditions to get a personalized explanation.', [])).toBe(true);
  });
});
