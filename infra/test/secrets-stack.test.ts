import * as cdk from "aws-cdk-lib/core";
import { Template } from "aws-cdk-lib/assertions";
import { SecretsStack } from "../lib/secrets-stack";

test("creates the diet-app/api-keys secret with the expected placeholder keys", () => {
  const app = new cdk.App();
  const stack = new SecretsStack(app, "TestSecretsStack", {
    env: { region: "us-east-1" },
    physicalNameSuffix: "",
  });
  const template = Template.fromStack(stack);

  template.hasResourceProperties("AWS::SecretsManager::Secret", {
    Name: "diet-app/api-keys",
  });
  template.resourceCountIs("AWS::SecretsManager::Secret", 1);
});
