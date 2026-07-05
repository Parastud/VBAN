// Expo config plugin: applies the Android release signing config from
// credentials.json on every `expo prebuild`, so it survives deleting android/.
//
// credentials.json stays the single source of truth for both local Gradle
// builds (./gradlew assembleRelease / npm run android) and EAS builds.
const fs = require('fs');
const path = require('path');
const { withAppBuildGradle } = require('@expo/config-plugins');

function readAndroidKeystore(projectRoot) {
  const credsPath = path.join(projectRoot, 'credentials.json');
  if (!fs.existsSync(credsPath)) return null;
  try {
    const creds = JSON.parse(fs.readFileSync(credsPath, 'utf8'));
    const ks = creds && creds.android && creds.android.keystore;
    if (!ks || !ks.keystorePath) return null;
    return ks;
  } catch (e) {
    console.warn('[withVbanSigning] Could not parse credentials.json:', e.message);
    return null;
  }
}

// Escape a value for a Groovy single-quoted string.
function sq(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

module.exports = function withVbanSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    const ks = readAndroidKeystore(cfg.modRequest.projectRoot);
    if (!ks) {
      console.warn(
        '[withVbanSigning] No android.keystore in credentials.json — leaving debug signing.'
      );
      return cfg;
    }

    let gradle = cfg.modResults.contents;
    if (gradle.includes('signingConfig signingConfigs.release')) {
      return cfg; // already applied
    }

    // Keystore path relative to project root (android/ resolves it via $rootDir/..).
    const rel = ks.keystorePath.replace(/^\.\//, '').replace(/\\/g, '/');

    // 1) Point the release BUILD TYPE at a release signing config.
    //    (Must run before we insert a `release` block into signingConfigs so the
    //    regex targets the release build type, not the new signing block.)
    gradle = gradle.replace(
      /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
      '$1signingConfig signingConfigs.release'
    );

    // 2) Add the release signing config next to the existing `debug` one.
    const releaseBlock =
      'signingConfigs {\n' +
      '        release {\n' +
      `            storeFile file("$rootDir/../${rel}")\n` +
      `            storePassword '${sq(ks.keystorePassword)}'\n` +
      `            keyAlias '${sq(ks.keyAlias)}'\n` +
      `            keyPassword '${sq(ks.keyPassword)}'\n` +
      '        }';
    gradle = gradle.replace(/signingConfigs\s*\{/, releaseBlock);

    cfg.modResults.contents = gradle;
    return cfg;
  });
};
