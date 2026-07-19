import * as cdk from "aws-cdk-lib/core";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as iam from "aws-cdk-lib/aws-iam";
import type * as apigateway from "aws-cdk-lib/aws-apigateway";
import { Construct } from "constructs";

export interface CognitoStackProps extends cdk.StackProps {
  /** The API the unauthenticated identity's role is scoped to invoke. */
  readonly api: apigateway.RestApi;
}

/**
 * Unauthenticated Cognito Identity Pool — scoped, temporary credentials for
 * the client-to-backend call. This is not a login system: there are no user
 * accounts, no user pool, nothing to sign up for. Every app install
 * resolves to an anonymous identity whose role can invoke exactly one API,
 * and nothing else.
 */
export class CognitoStack extends cdk.Stack {
  public readonly identityPool: cognito.CfnIdentityPool;
  public readonly unauthenticatedRole: iam.Role;

  constructor(scope: Construct, id: string, props: CognitoStackProps) {
    super(scope, id, props);

    this.identityPool = new cognito.CfnIdentityPool(this, "IdentityPool", {
      identityPoolName: "diet_app_identity_pool",
      allowUnauthenticatedIdentities: true,
      // No cognitoIdentityProviders / openIdConnectProviderArns / SAML —
      // this pool only ever issues unauthenticated identities.
    });

    this.unauthenticatedRole = new iam.Role(this, "UnauthenticatedRole", {
      description:
        "Assumed by anonymous Cognito identities from the mobile client. Scoped to invoke the diet-app API only.",
      assumedBy: new iam.FederatedPrincipal(
        "cognito-identity.amazonaws.com",
        {
          StringEquals: {
            "cognito-identity.amazonaws.com:aud": this.identityPool.ref,
          },
          "ForAnyValue:StringLike": {
            "cognito-identity.amazonaws.com:amr": "unauthenticated",
          },
        },
        "sts:AssumeRoleWithWebIdentity",
      ),
    });

    // Least-privilege: this role can do exactly one thing — call the
    // diet-app API. It has no other AWS permissions of any kind.
    this.unauthenticatedRole.addToPolicy(
      new iam.PolicyStatement({
        sid: "InvokeDietAppApiOnly",
        actions: ["execute-api:Invoke"],
        resources: [props.api.arnForExecuteApi()],
      }),
    );

    new cognito.CfnIdentityPoolRoleAttachment(this, "RoleAttachment", {
      identityPoolId: this.identityPool.ref,
      roles: {
        unauthenticated: this.unauthenticatedRole.roleArn,
      },
    });

    new cdk.CfnOutput(this, "IdentityPoolId", {
      value: this.identityPool.ref,
      description:
        "Cognito Identity Pool ID — the mobile client uses this to obtain scoped temporary credentials (Phase 6).",
    });
  }
}
