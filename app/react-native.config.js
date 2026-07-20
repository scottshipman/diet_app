/**
 * @nozbe/simdjson ships its own podspec, so React Native's autolinking
 * (`use_native_modules!` in ios/Podfile) detects and links it automatically
 * — but @morrowdigital/watermelondb-expo-plugin ALSO adds an explicit
 * `pod 'simdjson', path: ...` line to the Podfile (see its withWatermelon.js),
 * because WatermelonDB requires the npm-vendored simdjson build, not a
 * generically-autolinked one. The two mechanisms resolve the path to the
 * same real directory differently (one relative, one absolute via `node
 * --print require.resolve(...)`), so CocoaPods sees them as two different
 * sources for the same pod name and refuses to install ("multiple
 * dependencies with different sources for `simdjson`"). Excluding it from
 * autolinking here leaves the plugin's own explicit pod line as the only
 * source.
 */
module.exports = {
  dependencies: {
    '@nozbe/simdjson': {
      platforms: {
        ios: null,
      },
    },
  },
};
