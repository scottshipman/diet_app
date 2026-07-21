import Constants from 'expo-constants';

/**
 * Not secrets — the API base URL and Cognito Identity Pool ID are meant to
 * ship inside the public client. The Identity Pool only ever issues an
 * anonymous identity whose role can do exactly one thing
 * (execute-api:Invoke on this one API, per infra/lib/cognito-stack.ts); the
 * real secret (the USDA key) never leaves Secrets Manager/the Lambda.
 */
interface AppExtra {
  apiBaseUrl: string;
  identityPoolId: string;
  awsRegion: string;
}

function readExtra(): AppExtra {
  const extra = Constants.expoConfig?.extra as Partial<AppExtra> | undefined;
  if (!extra?.apiBaseUrl || !extra?.identityPoolId || !extra?.awsRegion) {
    throw new Error(
      'Missing app.json expo.extra config (apiBaseUrl/identityPoolId/awsRegion) — see infra/README.md outputs.',
    );
  }
  return extra as AppExtra;
}

export const appConfig = readExtra();
