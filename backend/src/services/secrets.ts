import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';

const client = new SecretsManagerClient({});

interface ApiKeys {
  USDA_FDC_API_KEY: string;
  EDAMAM_API_KEY: string;
  SPOONACULAR_API_KEY: string;
}

let cached: ApiKeys | null = null;

/**
 * `EDAMAM_API_KEY`/`SPOONACULAR_API_KEY` are deliberately blank strings in
 * the deployed secret today (see infra/lib/secrets-stack.ts) — unused
 * future-feature placeholders, not a sign anything's broken. Only
 * `USDA_FDC_API_KEY` is load-bearing (it's the one key actually used, in
 * usdaClient.ts's request URLs), so it's the only one checked for
 * non-emptiness; the other two are checked for type only.
 */
function assertValidApiKeys(value: unknown): asserts value is ApiKeys {
  if (typeof value !== 'object' || value === null) {
    throw new Error('API keys secret is not a JSON object');
  }
  const record = value as Record<string, unknown>;
  if (typeof record.USDA_FDC_API_KEY !== 'string' || record.USDA_FDC_API_KEY.length === 0) {
    throw new Error('API keys secret is missing a non-empty USDA_FDC_API_KEY');
  }
  if (typeof record.EDAMAM_API_KEY !== 'string' || typeof record.SPOONACULAR_API_KEY !== 'string') {
    throw new Error('API keys secret has a malformed EDAMAM_API_KEY/SPOONACULAR_API_KEY (expected strings)');
  }
}

/**
 * Fetched once per warm Lambda execution environment, not per-request —
 * the key doesn't change mid-container-lifetime under normal operation, and
 * Secrets Manager has its own request-rate cost.
 */
export async function getApiKeys(): Promise<ApiKeys> {
  if (cached) {
    return cached;
  }
  const secretArn = process.env.API_KEYS_SECRET_ARN;
  if (!secretArn) {
    throw new Error('API_KEYS_SECRET_ARN is not set');
  }
  const result = await client.send(new GetSecretValueCommand({ SecretId: secretArn }));
  if (!result.SecretString) {
    throw new Error('Secret has no SecretString');
  }
  const parsed: unknown = JSON.parse(result.SecretString);
  assertValidApiKeys(parsed);
  cached = parsed;
  return cached;
}
