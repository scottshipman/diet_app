import { Sha256 } from '@aws-crypto/sha256-js';
import { HttpRequest } from '@smithy/protocol-http';
import { SignatureV4 } from '@aws-sdk/signature-v4';
import { appConfig } from '../../config';
import { getUnauthenticatedCredentials } from './cognitoCredentials';

/**
 * Signs and sends a request to the diet-app API using the app's
 * Cognito-issued temporary credentials — this is what "IAM-authorized,
 * no static client-side key" (per the architecture doc/Phase 6 AC) means
 * in practice on the client side. `@aws-crypto/sha256-js` is a pure-JS
 * SHA-256/HMAC implementation specifically so this works under Hermes
 * without a native crypto module beyond the getRandomValues polyfill
 * already wired in src/polyfills/webCrypto.ts.
 */
async function signedRequest(
  method: 'GET' | 'POST',
  path: string,
  options?: { query?: Record<string, string>; body?: unknown },
): Promise<Response> {
  // A leading slash on `path` would make `new URL` resolve it as
  // origin-relative, silently dropping the base URL's "/prod" stage path —
  // strip it so the relative resolution appends onto the base instead.
  const base = appConfig.apiBaseUrl.endsWith('/') ? appConfig.apiBaseUrl : `${appConfig.apiBaseUrl}/`;
  const relativePath = path.startsWith('/') ? path.slice(1) : path;
  const url = new URL(relativePath, base);
  if (options?.query) {
    for (const [key, value] of Object.entries(options.query)) {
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

  const bodyString = options?.body !== undefined ? JSON.stringify(options.body) : undefined;

  const request = new HttpRequest({
    method,
    protocol: url.protocol,
    hostname: url.hostname,
    path: url.pathname,
    query: Object.fromEntries(url.searchParams.entries()),
    headers: {
      host: url.hostname,
      ...(bodyString ? { 'content-type': 'application/json' } : {}),
    },
    body: bodyString,
  });

  const signedReq = await signer.sign(request);

  return fetch(url.toString(), {
    method,
    headers: signedReq.headers as Record<string, string>,
    body: bodyString,
  });
}

export function signedGet(path: string, query?: Record<string, string>): Promise<Response> {
  return signedRequest('GET', path, { query });
}

export function signedPost(path: string, body: unknown): Promise<Response> {
  return signedRequest('POST', path, { body });
}
