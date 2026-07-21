import { Sha256 } from '@aws-crypto/sha256-js';
import { HttpRequest } from '@smithy/protocol-http';
import { SignatureV4 } from '@aws-sdk/signature-v4';
import { appConfig } from '../../config';
import { getUnauthenticatedCredentials } from './cognitoCredentials';

/**
 * Signs and sends a GET request to the diet-app API using the app's
 * Cognito-issued temporary credentials — this is what "IAM-authorized,
 * no static client-side key" (per the architecture doc/Phase 6 AC) means
 * in practice on the client side. `@aws-crypto/sha256-js` is a pure-JS
 * SHA-256/HMAC implementation specifically so this works under Hermes
 * without a native crypto module beyond the getRandomValues polyfill
 * already wired in src/polyfills/webCrypto.ts.
 */
export async function signedGet(path: string, query?: Record<string, string>): Promise<Response> {
  // A leading slash on `path` would make `new URL` resolve it as
  // origin-relative, silently dropping the base URL's "/prod" stage path —
  // strip it so the relative resolution appends onto the base instead.
  const base = appConfig.apiBaseUrl.endsWith('/') ? appConfig.apiBaseUrl : `${appConfig.apiBaseUrl}/`;
  const relativePath = path.startsWith('/') ? path.slice(1) : path;
  const url = new URL(relativePath, base);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }
  }

  const credentials = await getUnauthenticatedCredentials();

  const signer = new SignatureV4({
    credentials,
    region: appConfig.awsRegion,
    service: 'execute-api',
    sha256: Sha256,
  });

  const request = new HttpRequest({
    method: 'GET',
    protocol: url.protocol,
    hostname: url.hostname,
    path: url.pathname,
    query: Object.fromEntries(url.searchParams.entries()),
    headers: { host: url.hostname },
  });

  const signedRequest = await signer.sign(request);

  return fetch(url.toString(), {
    method: 'GET',
    headers: signedRequest.headers as Record<string, string>,
  });
}
