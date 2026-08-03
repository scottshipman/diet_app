const { withDangerousMod, withProjectBuildGradle } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Turns on WatermelonDB's SQLCipher build flag (patched in via
 * patches/@nozbe+watermelondb+0.28.0.patch) on both platforms. `expo
 * prebuild` regenerates ios/Podfile and android/build.gradle from scratch
 * on every build, so this can't be a one-time hand-edit -- it has to be a
 * config plugin that re-applies on every prebuild.
 *
 * iOS: WatermelonDB.podspec reads the global Ruby variable $isEncryptedDB.
 * Android: native/android-jsi/build.gradle reads rootProject.hasProperty('encryptedDB').
 */
function withSqlCipherIOS(config) {
  return withDangerousMod(config, [
    'ios',
    async (config) => {
      const podfilePath = path.join(config.modRequest.platformProjectRoot, 'Podfile');
      const contents = fs.readFileSync(podfilePath, 'utf-8');
      if (!contents.includes('$isEncryptedDB')) {
        fs.writeFileSync(podfilePath, `$isEncryptedDB = true\n${contents}`);
      }
      return config;
    },
  ]);
}

function withSqlCipherAndroid(config) {
  return withProjectBuildGradle(config, (config) => {
    if (!config.modResults.contents.includes('ext.encryptedDB')) {
      config.modResults.contents = `rootProject.ext.encryptedDB = true\n${config.modResults.contents}`;
    }
    return config;
  });
}

module.exports = function withSqlCipher(config) {
  config = withSqlCipherIOS(config);
  config = withSqlCipherAndroid(config);
  return config;
};
