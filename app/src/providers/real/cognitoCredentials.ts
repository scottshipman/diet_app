import { appConfig } from '../../config';

export interface AwsCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
  expiration?: Date;
}

let cachedIdentityId: string | null = null;
let cachedCredentials: AwsCredentials | null = null;

const REFRESH_MARGIN_MS = 60_000;

function isExpiringSoon(credentials: AwsCredentials): boolean {
  if (!credentials.expiration) {
    return false;
  }
  return credentials.expiration.getTime() - Date.now() < REFRESH_MARGIN_MS;
}

/**
 * Calls the Cognito Identity service's JSON 1.1 API directly via `fetch`,
 * rather than the `@aws-sdk/client-cognito-identity` SDK client. GetId and
 * GetCredentialsForIdentity are unauthenticated/unsigned operations by
 * design (the whole point of an unauthenticated identity pool), so no
 * request signing is needed here — only `signedFetch.ts`'s calls to our
 * own API Gateway need SigV4.
 *
 * The SDK client was tried first and hit a real upstream compatibility
 * gap: `@aws-sdk/client-cognito-identity` has no modern package.json
 * "exports" map, so Metro resolves its plain Node runtime config (which
 * unconditionally calls `emitWarningIfUnsupportedVersion` from
 * `@aws-sdk/core/client`) — but `@aws-sdk/core` *does* have a modern
 * "exports" map with a "react-native" condition, so Metro resolves that
 * one import through the React-Native-targeted build, where the same
 * function is deliberately stubbed as `Symbol.for("node-only")` (Node-only
 * functionality has no RN equivalent). Calling that stub throws
 * `TypeError: Symbol(node-only) is not a function` — a real
 * cross-package version mismatch, not something fixable via Metro
 * resolver config. This tiny, stable, two-operation API surface is
 * simpler and more robust to call directly.
 */
async function callCognitoIdentity<T>(target: string, body: unknown): Promise<T> {
  const response = await fetch(`https://cognito-identity.${appConfig.awsRegion}.amazonaws.com/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityService.${target}`,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new Error(`Cognito Identity ${target} failed: ${response.status} ${errorBody}`);
  }
  return response.json();
}

interface GetIdResponse {
  IdentityId?: string;
}

interface GetCredentialsForIdentityResponse {
  Credentials?: {
    AccessKeyId?: string;
    SecretKey?: string;
    SessionToken?: string;
    /** Epoch seconds, per the AWS JSON 1.1 protocol's timestamp serialization. */
    Expiration?: number;
  };
}

/**
 * Resolves scoped, temporary AWS credentials for the app's single anonymous
 * Cognito identity — no login, no user accounts, just an anonymous identity
 * whose IAM role can invoke this one API (per infra/lib/cognito-stack.ts).
 * Cached in memory and refreshed a minute before expiry; the identity ID
 * itself is stable for the life of the app process once resolved once.
 */
export async function getUnauthenticatedCredentials(): Promise<AwsCredentials> {
  if (cachedCredentials && !isExpiringSoon(cachedCredentials)) {
    return cachedCredentials;
  }

  if (!cachedIdentityId) {
    const { IdentityId } = await callCognitoIdentity<GetIdResponse>('GetId', {
      IdentityPoolId: appConfig.identityPoolId,
    });
    if (!IdentityId) {
      throw new Error('Cognito GetId did not return an IdentityId');
    }
    cachedIdentityId = IdentityId;
  }

  const { Credentials } = await callCognitoIdentity<GetCredentialsForIdentityResponse>(
    'GetCredentialsForIdentity',
    { IdentityId: cachedIdentityId },
  );
  if (!Credentials?.AccessKeyId || !Credentials.SecretKey || !Credentials.SessionToken) {
    throw new Error('Cognito GetCredentialsForIdentity did not return usable credentials');
  }

  cachedCredentials = {
    accessKeyId: Credentials.AccessKeyId,
    secretAccessKey: Credentials.SecretKey,
    sessionToken: Credentials.SessionToken,
    expiration: Credentials.Expiration ? new Date(Credentials.Expiration * 1000) : undefined,
  };
  return cachedCredentials;
}

/** Test-only escape hatch — production code never needs to reset this. */
export function _resetCognitoCredentialsCacheForTests(): void {
  cachedIdentityId = null;
  cachedCredentials = null;
}
