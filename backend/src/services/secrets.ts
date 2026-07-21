import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';

const client = new SecretsManagerClient({});

interface ApiKeys {
  USDA_FDC_API_KEY: string;
  EDAMAM_API_KEY: string;
  SPOONACULAR_API_KEY: string;
}

let cached: ApiKeys | null = null;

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
  cached = JSON.parse(result.SecretString) as ApiKeys;
  return cached;
}
