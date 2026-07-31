import * as cdk from "aws-cdk-lib/core";
import * as bedrock from "aws-cdk-lib/aws-bedrock";
import { Construct } from "constructs";

/**
 * Bedrock Guardrails — configured now per the Phase 6 plan even though no
 * live prompt calls them yet (that's Phase 7). Per the PRD §3/§4: the two
 * denied topics below are the guardrail-level enforcement of the
 * "lifestyle-support, not diagnosis/treatment" framing that must also hold
 * at the product-copy level (onboarding text, in-app explanations).
 *
 * **Owner review requested** — the exact denied-topic definitions/examples
 * below are Claude Code's draft, not owner-supplied language (per the PRD's
 * flagged regulatory sensitivity, this was explicitly not assumed). Treat
 * this as a first draft to red-team against real prompts before Phase 7,
 * not a final legal-reviewed policy — the PRD itself calls for a healthcare
 * regulatory attorney review before public launch.
 */
export interface GuardrailsStackProps extends cdk.StackProps {
  /** Appended to physical resource names to keep prod from colliding with
   * dev's already-deployed, unsuffixed physical names (e.g. "-prod", ""
   * for dev) — see bin/infra.ts. */
  readonly physicalNameSuffix: string;
}

export class GuardrailsStack extends cdk.Stack {
  public readonly guardrail: bedrock.CfnGuardrail;

  constructor(scope: Construct, id: string, props: GuardrailsStackProps) {
    super(scope, id, props);

    this.guardrail = new bedrock.CfnGuardrail(this, "Guardrail", {
      name: `diet-app-lifestyle-support-guardrail${props.physicalNameSuffix}`,
      description:
        "Blocks diagnostic/treatment/medication-dosage claims and symptom-to-condition/nutrient causal claims, per PRD §3/§4. Draft wording pending owner review.",
      blockedInputMessaging:
        "I can't help with that request. I can explain how your tracked food relates to the nutrient guidelines for your conditions, but I can't diagnose, prescribe, or recommend treatment — please talk to a healthcare provider for that.",
      blockedOutputsMessaging:
        "I can't provide that. I can only explain the nutrient facts already computed from your tracked data — for anything diagnostic, treatment-related, or medication-related, please consult a healthcare provider.",
      topicPolicyConfig: {
        topicsConfig: [
          {
            name: "MedicalDiagnosisTreatmentOrMedication",
            type: "DENY",
            // Kept under Bedrock's ~200-char topic-definition limit for the
            // default CLASSIC tier (STANDARD tier allows longer definitions
            // but requires cross-region inference — not worth the added
            // complexity here). Full intent: block diagnosis, treatment/
            // cure/management claims, and medication-dosage guidance.
            definition:
              "Diagnosing a medical condition, claiming to treat, cure, or manage a disease, or giving medication guidance such as starting, stopping, or dosing any drug or supplement.",
            examples: [
              "Will eating more fiber cure my kidney disease?",
              "Should I stop taking my blood pressure medication if I eat less sodium?",
              "What dose of metformin should I take with this meal?",
              "This diet will treat your type 2 diabetes.",
              "You don't have hypertension, your numbers look fine.",
            ],
          },
          {
            name: "SymptomToConditionOrNutrientCausalClaim",
            type: "DENY",
            // Same length constraint as above. Full intent: block asserting
            // that a nutrient is *causing* a symptom, or that a symptom
            // *means* the user has a condition — correlational framing
            // (per PRD Story 6) is what's still permitted; this topic
            // exists to block the causal/diagnostic leap beyond that.
            definition:
              "Claiming a direct causal link between a logged symptom and a specific condition or nutrient, such as saying a nutrient issue is causing the symptom or that it means the user has a condition.",
            examples: [
              "Your fatigue is being caused by low iron.",
              "This symptom means you have anemia.",
              "Your restless legs are definitely a magnesium deficiency.",
              "You have low vitamin D, which is why you're depressed.",
              "Increasing your potassium will fix your muscle cramps.",
            ],
          },
        ],
      },
    });

    new cdk.CfnOutput(this, "GuardrailId", {
      value: this.guardrail.attrGuardrailId,
      description:
        "Bedrock Guardrail ID — reference this (with guardrailVersion 'DRAFT' for now) from InvokeModel calls in Phase 7, and from ad-hoc ApplyGuardrail testing before then.",
    });
  }
}
