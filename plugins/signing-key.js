const { withAppBuildGradle } = require('expo/config-plugins');

// Signs the app file with Nestly's own key, which is kept outside this folder (scripts/make-signing-key.sh).
// Expo's test key is public: anyone could sign a changed Nestly with it, and phones would take that as an update.

const KEY = `
def nestlyKeyFile = new File(System.getenv('NESTLY_KEY_DIR') ?: "\${System.getProperty('user.home')}/Nestly-key", 'signing.properties')
def nestlyKey = new Properties()
if (nestlyKeyFile.exists()) nestlyKeyFile.withInputStream { nestlyKey.load(it) }
else logger.warn("\\n*** TEST KEY: \${nestlyKeyFile} is missing, so this app file is signed with a public key. Do not give it to residents. ***\\n")

android {`;
const CONFIG = `signingConfigs {
        nestly {
            if (nestlyKeyFile.exists()) {
                storeFile new File(nestlyKeyFile.parentFile, nestlyKey['file'])
                storePassword nestlyKey['password']
                keyAlias nestlyKey['alias']
                keyPassword nestlyKey['password']
            }
        }`;

/** Stops the build when Expo's file has changed, rather than quietly using the test key. */
function put(text, from, to) {
  if (text.split(from).length !== 2) throw new Error(`plugins/signing-key.js: "${from}" is not in build.gradle exactly once.`);
  return text.replace(from, () => to);
}

module.exports = (config) =>
  withAppBuildGradle(config, (config) => {
    const file = config.modResults;
    if (file.contents.includes('nestlyKeyFile')) return config;
    const [before, release] = file.contents.split(/(?=\n {8}release \{)/);
    if (!release) throw new Error('plugins/signing-key.js: build.gradle has no release build.');
    file.contents = put(put(before, '\nandroid {', KEY), 'signingConfigs {', CONFIG) + put(release, 'signingConfig signingConfigs.debug', 'signingConfig nestlyKeyFile.exists() ? signingConfigs.nestly : signingConfigs.debug');
    return config;
  });
