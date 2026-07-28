import { getConditionEducationContent, getRuleSource } from '../conditionEducation';
import { conditionRules } from '../../content';

describe('getConditionEducationContent', () => {
  it('returns null for an unknown condition id', () => {
    expect(getConditionEducationContent('not_a_real_condition' as never)).toBeNull();
  });

  it('uses the real condition name and the real, already-cited source — never fabricated copy', () => {
    const content = getConditionEducationContent('hypertension');
    expect(content?.conditionName).toBe('Hypertension (High Blood Pressure)');
    expect(content?.thresholds).toHaveLength(1);

    const [sodium] = content!.thresholds;
    const actualRule = conditionRules.find((r) => r.id === 'hypertension_sodium_ceiling');
    expect(sodium.ruleId).toBe('hypertension_sodium_ceiling');
    expect(sodium.label).toBe('Sodium');
    expect(sodium.kind).toBe('limit');
    expect(sodium.value).toBe((actualRule as { dailyLimit: number }).dailyLimit);
    expect(sodium.unit).toBe('mg');
    // The disclosed source must be exactly the source the evaluator's own
    // rule carries — this is the entire point of sourcing this content
    // live from condition-rules.json rather than separately-authored copy.
    expect(sodium.source).toBe(actualRule?.source);
    expect(sodium.source).toMatch(/American Heart Association/);
  });

  it('reports every ceiling/floor rule for a multi-rule condition (CKD: sodium, potassium, phosphorus)', () => {
    const content = getConditionEducationContent('ckd');
    const labels = content?.thresholds.map((t) => t.label).sort();
    expect(labels).toEqual(['Phosphorus', 'Potassium', 'Sodium']);
    expect(content?.thresholds.every((t) => t.kind === 'limit')).toBe(true);
    expect(content?.thresholds.every((t) => t.source.length > 0)).toBe(true);
  });

  it('includes a floor rule as "target", not "limit" (hyperlipidemia fiber)', () => {
    const content = getConditionEducationContent('hyperlipidemia');
    const fiber = content?.thresholds.find((t) => t.label === 'Fiber');
    expect(fiber?.kind).toBe('target');
    expect(fiber?.unit).toBe('g');
  });

  it('carries the rule\'s note through verbatim when present, and omits it when absent', () => {
    const ckd = getConditionEducationContent('ckd');
    const potassium = ckd?.thresholds.find((t) => t.label === 'Potassium');
    expect(potassium?.note).toMatch(/general reference value/);

    const hypertension = getConditionEducationContent('hypertension');
    expect(hypertension?.thresholds[0].note).toBeUndefined();
  });

  it('excludes flag and requires_data rules — only numeric ceiling/floor rules have a dashboard number to disclose', () => {
    const nafld = getConditionEducationContent('nafld');
    // nafld has 2 ceiling rules (sat fat, added sugar) + 1 flag rule
    // (alcohol) in condition-rules.json — the flag must not appear here.
    expect(nafld?.thresholds).toHaveLength(2);
    expect(nafld?.thresholds.some((t) => t.label === 'Alcohol content')).toBe(false);

    const diabetes = getConditionEducationContent('type2_diabetes');
    // 1 ceiling rule (added sugar) + 1 requires_data rule (carb
    // consistency) — the requires_data rule must not appear here.
    expect(diabetes?.thresholds).toHaveLength(1);
    expect(diabetes?.thresholds[0].label).toBe('Added sugar');
  });

  it('infers kcal for calories (the one nutrient with no unit suffix)', () => {
    const obesity = getConditionEducationContent('obesity_weight_management');
    const calorieThreshold = obesity?.thresholds.find((t) => t.label === 'Calories');
    expect(calorieThreshold?.unit).toBe('kcal');
  });

  it('never leaks an internal filename or a cross-reference to another rule/condition into a displayed source/note (regression, 2026-07-24)', () => {
    // A real incident: nutrient-reference-values.json's ironMg source used
    // to read "...same reasoning as condition-rules.json's ADHD protein
    // floor" — a raw internal cross-file reference rendered verbatim in
    // SymptomEducationModal. condition-rules.json has the same class of
    // risk (its own file name, or another condition's name, inside a
    // ceiling/floor rule's source/note). Every ceiling/floor rule across
    // every condition is checked here, not just the one that leaked.
    const forbidden = /condition-rules\.json|nutrient-reference-values\.json|symptom-nutrient-mapping\.json/i;
    const conditionIds = [
      'hypertension',
      'hyperlipidemia',
      'type2_diabetes',
      'obesity_weight_management',
      'ckd',
      'nafld',
      'adhd',
    ] as const;

    for (const conditionId of conditionIds) {
      const content = getConditionEducationContent(conditionId);
      for (const threshold of content?.thresholds ?? []) {
        expect(threshold.source).not.toMatch(forbidden);
        if (threshold.note) {
          expect(threshold.note).not.toMatch(forbidden);
        }
      }
    }
  });
});

describe('getRuleSource', () => {
  it('returns undefined for an unknown rule id', () => {
    expect(getRuleSource('not_a_real_rule')).toBeUndefined();
  });

  it('returns the real source for a ceiling/floor rule, matching getConditionEducationContent', () => {
    const sodium = getRuleSource('hypertension_sodium_ceiling');
    expect(sodium?.source).toMatch(/American Heart Association/);
  });

  it('also covers flag rules, which getConditionEducationContent deliberately excludes', () => {
    const alcohol = conditionRules.find((r) => r.conditionId === 'nafld' && r.type === 'flag');
    expect(alcohol).toBeDefined();
    const result = getRuleSource(alcohol!.id);
    expect(result?.source).toBe(alcohol!.source);
  });

  it('never leaks an internal planning-doc reference ("PRD", a section symbol, or a dev-phase number) into any rule\'s source/note, across every rule type (regression, 2026-07-28 — RecipeDetailScreen\'s new per-fact sourcing was the first path to render a flag rule\'s source, and surfaced adhd_artificial_dye_flag\'s "PRD §3" citation to real users)', () => {
    // Broader than the filename-leak regression above: this scans every
    // rule (ceiling/floor/flag/requires_data) directly off conditionRules,
    // not just the ceiling/floor subset getConditionEducationContent
    // exposes — getRuleSource (unlike that function) is used against every
    // rule type, so every rule type's source/note needs the same hygiene.
    const forbidden = /\bPRD\b|§|Phase \d/i;
    for (const rule of conditionRules) {
      expect(rule.source).not.toMatch(forbidden);
      if (rule.note) {
        expect(rule.note).not.toMatch(forbidden);
      }
      if (rule.type === 'requires_data') {
        expect(rule.reason).not.toMatch(forbidden);
      }
    }
  });

  it('never phrases a source/note as a direct instruction to the user (regression, 2026-07-28 — owner flagged nafld_alcohol_flag\'s source, "NAFLD patients should minimize alcohol use...", as reading too close to a SaMD-flagged clinical directive)', () => {
    // A citation should state what a source says/found, never tell the
    // user what to do — "should"/"must" are the tell. This is deliberately
    // blunt (forbids the word outright, not just certain phrasings of it):
    // every existing citation in this file already gets by without
    // "should"/"must" by describing guidance rather than issuing it (e.g.
    // "commonly recommended for..." not "you should..."), so there's no
    // legitimate citation this should ever need to reject.
    const forbidden = /\b(should|must)\b/i;
    for (const rule of conditionRules) {
      expect(rule.source).not.toMatch(forbidden);
      if (rule.note) {
        expect(rule.note).not.toMatch(forbidden);
      }
    }
  });
});
