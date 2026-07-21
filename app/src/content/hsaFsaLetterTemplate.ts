/**
 * Phase 10 — the PRD's "HSA/FSA self-service documentation (in-app
 * guidance + downloadable superbill/LMN template, no billing
 * infrastructure)". Owner's explicit scope choice: a Letter of Medical
 * Necessity template only, not a superbill — this app performs no
 * billable medical procedures and has no CPT/ICD-10 coding to issue, so a
 * traditional superbill doesn't apply; an LMN (a letter the user's own
 * treating provider reviews, completes, and signs) is the piece that
 * actually maps onto what this app can honestly attest to.
 *
 * This is financial/medical-adjacent language Claude Code drafted, not
 * owner- or attorney-supplied — same "first draft, not final, needs real
 * review" status as condition-rules.json and the Bedrock Guardrail
 * wording. The disclaimer at the bottom is load-bearing, not boilerplate:
 * it's the only thing standing between this template and someone
 * mistaking it for actual legal/tax/medical advice.
 *
 * Deliberately has no field for the patient's name — this app never
 * collects one anywhere (fully anonymous, local-only, no accounts), so
 * that blank stays a literal blank for the user to fill in by hand,
 * consistent with never inventing or storing PII it doesn't have.
 */
export function buildHsaFsaLetterText(activeConditionNames: string[], today: Date = new Date()): string {
  const dateStr = today.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  const conditionsSection =
    activeConditionNames.length > 0
      ? activeConditionNames.map((name) => `  - ${name}`).join('\n')
      : '  - [No conditions are currently logged in the app — add your condition(s) in Settings before using this letter.]';

  return `LETTER OF MEDICAL NECESSITY (TEMPLATE)

Date: ${dateStr}

To Whom It May Concern:

I am the treating healthcare provider for my patient, ______________________________, and I am familiar with their medical history and current treatment plan.

I am writing to confirm that participation in a condition-specific dietary tracking and nutrition-management program is medically necessary for this patient in connection with the management of the following diagnosed condition(s):

${conditionsSection}

This type of program supports adherence to the dietary guidelines relevant to the condition(s) above and is recommended as part of this patient's overall care plan.

Provider name: ______________________________
Credentials: ______________________________
Signature: ______________________________
Date: ______________________________
Contact information: ______________________________

---
This is a general template, not legal, tax, or medical advice, and has not been reviewed by an attorney or accountant. Please have your own healthcare provider review, complete, and sign this letter, and confirm HSA/FSA reimbursement eligibility with your plan administrator or a tax professional before submitting it.`;
}
