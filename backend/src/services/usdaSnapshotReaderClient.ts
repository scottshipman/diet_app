import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';

let cachedClient: LambdaClient | undefined;

function getClient(): LambdaClient {
  if (!cachedClient) {
    cachedClient = new LambdaClient({});
  }
  return cachedClient;
}

export type UsdaSnapshotReaderRequest =
  | { operation: 'search'; query: string }
  | { operation: 'detail'; fdcId: number };

interface UsdaSnapshotReaderSuccess<T> {
  ok: true;
  result: T;
}
interface UsdaSnapshotReaderFailure {
  ok: false;
  message: string;
}

/**
 * Synchronously invokes the EFS-mounted snapshot-reader Lambda (Phase 13 —
 * see backend/src/handlers/usdaSnapshotReader.ts) and returns its result.
 * Throws on any failure: a Lambda platform error, a cold-start timeout, or
 * an application-level `{ ok: false }` response. usdaClient.ts catches
 * every throw here and falls back to the live FoodData Central API, the
 * same "never a broken search" posture already used when no snapshot is
 * configured at all.
 */
export async function invokeUsdaSnapshotReader<T>(
  functionName: string,
  request: UsdaSnapshotReaderRequest,
): Promise<T> {
  const response = await getClient().send(
    new InvokeCommand({
      FunctionName: functionName,
      InvocationType: 'RequestResponse',
      Payload: Buffer.from(JSON.stringify(request)),
    }),
  );

  if (response.FunctionError) {
    throw new Error(`USDA snapshot reader Lambda returned a function error: ${response.FunctionError}`);
  }
  if (!response.Payload) {
    throw new Error('USDA snapshot reader Lambda returned an empty payload');
  }

  const parsed = JSON.parse(Buffer.from(response.Payload).toString('utf-8')) as
    | UsdaSnapshotReaderSuccess<T>
    | UsdaSnapshotReaderFailure;
  if (!parsed.ok) {
    throw new Error(`USDA snapshot reader Lambda reported an error: ${parsed.message}`);
  }
  return parsed.result;
}

/** Test-only: clears the module-level Lambda client cache. */
export function __resetUsdaSnapshotReaderClientForTests(): void {
  cachedClient = undefined;
}
