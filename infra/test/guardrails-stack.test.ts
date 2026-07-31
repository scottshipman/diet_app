import * as cdk from "aws-cdk-lib/core";
import { Template, Match } from "aws-cdk-lib/assertions";
import { GuardrailsStack } from "../lib/guardrails-stack";

function buildGuardrailsTemplate() {
  const app = new cdk.App();
  const env = { region: "us-east-1" };
  const stack = new GuardrailsStack(app, "TestGuardrailsStack", { env, physicalNameSuffix: "" });
  return Template.fromStack(stack);
}

test("creates exactly one guardrail", () => {
  const template = buildGuardrailsTemplate();
  template.resourceCountIs("AWS::Bedrock::Guardrail", 1);
});

test("denies both the diagnostic/treatment and symptom-causal-claim topics", () => {
  const template = buildGuardrailsTemplate();

  template.hasResourceProperties("AWS::Bedrock::Guardrail", {
    TopicPolicyConfig: {
      TopicsConfig: Match.arrayWith([
        Match.objectLike({
          Name: "MedicalDiagnosisTreatmentOrMedication",
          Type: "DENY",
        }),
        Match.objectLike({
          Name: "SymptomToConditionOrNutrientCausalClaim",
          Type: "DENY",
        }),
      ]),
    },
  });
});
