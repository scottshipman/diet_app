import type { APIGatewayProxyHandler } from "aws-lambda";

/**
 * Placeholder handler for the Phase 0 infrastructure shell.
 *
 * This proves the Lambda + API Gateway + IAM-auth wiring end-to-end without
 * any real business logic. USDA FoodData Central lookups and Bedrock
 * invocation are added in Phase 6, behind this same handler entry point.
 */
export const handler: APIGatewayProxyHandler = async () => {
  return {
    statusCode: 501,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Not implemented — USDA/Bedrock routing lands in Phase 6.",
    }),
  };
};
