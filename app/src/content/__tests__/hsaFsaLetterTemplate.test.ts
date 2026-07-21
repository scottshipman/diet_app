import { buildHsaFsaLetterText } from '../hsaFsaLetterTemplate';

describe('buildHsaFsaLetterText', () => {
  it('lists every active condition name', () => {
    const text = buildHsaFsaLetterText(['Hypertension (High Blood Pressure)', 'Chronic Kidney Disease (CKD)']);

    expect(text).toContain('Hypertension (High Blood Pressure)');
    expect(text).toContain('Chronic Kidney Disease (CKD)');
  });

  it('includes the given date, formatted', () => {
    const text = buildHsaFsaLetterText(['Hypertension'], new Date('2026-07-21T12:00:00Z'));

    expect(text).toContain('July 21, 2026');
  });

  it('shows a placeholder prompting the user to add conditions when none are active, rather than an empty list', () => {
    const text = buildHsaFsaLetterText([]);

    expect(text).toContain('No conditions are currently logged');
  });

  it('never includes a patient-name field — this app collects no PII', () => {
    const text = buildHsaFsaLetterText(['Hypertension']);

    expect(text.toLowerCase()).not.toMatch(/patient name:/);
  });

  it('always includes the not-legal-or-tax-advice disclaimer', () => {
    const text = buildHsaFsaLetterText(['Hypertension']);

    expect(text).toContain('not legal, tax, or medical advice');
  });

  it('always includes blank fields for the provider to complete and sign', () => {
    const text = buildHsaFsaLetterText(['Hypertension']);

    expect(text).toContain('Provider name:');
    expect(text).toContain('Signature:');
  });
});
