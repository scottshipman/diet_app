import {
  CognitoIdentityClient,
  GetCredentialsForIdentityCommand,
  GetIdCommand,
} from '@aws-sdk/client-cognito-identity';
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

  const client = new CognitoIdentityClient({ region: appConfig.awsRegion });

  if (!cachedIdentityId) {
    const { IdentityId } = await client.send(
      new GetIdCommand({ IdentityPoolId: appConfig.identityPoolId }),
    );
    if (!IdentityId) {
      throw new Error('Cognito GetId did not return an IdentityId');
    }
    cachedIdentityId = IdentityId;
  }

  const { Credentials } = await client.send(
    new GetCredentialsForIdentityCommand({ IdentityId: cachedIdentityId }),
  );
  if (!Credentials?.AccessKeyId || !Credentials.SecretKey || !Credentials.SessionToken) {
    throw new Error('Cognito GetCredentialsForIdentity did not return usable credentials');
  }

  cachedCredentials = {
    accessKeyId: Credentials.AccessKeyId,
    secretAccessKey: Credentials.SecretKey,
    sessionToken: Credentials.SessionToken,
    expiration: Credentials.Expiration,
  };
  return cachedCredentials;
}

/** Test-only escape hatch — production code never needs to reset this. */
export function _resetCognitoCredentialsCacheForTests(): void {
  cachedIdentityId = null;
  cachedCredentials = null;
}
