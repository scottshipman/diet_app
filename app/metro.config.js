// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// The AWS SDK v3 clients (@aws-sdk/client-cognito-identity, pulled in for
// the Phase 6 Cognito unauthenticated-identity flow) statically import
// @aws-sdk/credential-provider-node's full default credential-provider
// chain (EC2/ECS instance-metadata, shared-config-file, etc.) even though
// this app always resolves credentials via a real GetId/
// GetCredentialsForIdentity network call and never needs that fallback
// chain — those two Cognito Identity operations are unsigned/anonymous by
// AWS's own API design, so the chain is genuinely unreachable dead code
// here. Metro still has to bundle it (static require-graph resolution,
// not reachability-at-runtime), and it references Node-only core modules
// (node:http, node:https, ...) that have no React Native equivalent and
// no browser-safe alternate entry point in these packages' package.json.
// Stubbing every `node:`-prefixed request to an empty module is safe: the
// only code reachable from those imports is the credential-provider-imds/
// container-credentials path, which this app never actually invokes.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith('node:')) {
    return { type: 'empty' };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
