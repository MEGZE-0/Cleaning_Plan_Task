const { mkdirSync, writeFileSync } = require('node:fs');
const { isIPv4 } = require('node:net');
const { join } = require('node:path');
const { AndroidConfig, withAndroidManifest, withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');

module.exports = ({ config }) => {
  const googleServicesFile = process.env.FIREBASE_ANDROID_CONFIG?.trim();
  if (googleServicesFile) config.android = { ...config.android, googleServicesFile };

  if (process.platform === 'win32') {
    config = withAppBuildGradle(config, (mod) => {
      // Keep generated React Native C++ object paths within Windows Ninja's limit.
      if (mod.modResults.contents.includes('CMAKE_OBJECT_PATH_MAX')) return mod;
      mod.modResults.contents = mod.modResults.contents
        .replace('android {', 'android {\n    externalNativeBuild {\n        cmake { buildStagingDirectory new File(gradle.gradleUserHomeDir, "cp-" + project.projectDir.absolutePath.hashCode()) }\n    }')
        .replace('defaultConfig {', 'defaultConfig {\n        externalNativeBuild {\n            cmake { arguments "-DCMAKE_OBJECT_PATH_MAX=255" }\n        }');
      return mod;
    });
  }

  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  if (!apiUrl) return config;

  const { protocol, hostname } = new URL(apiUrl);
  const privateIp = isIPv4(hostname) && /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|127\.)/.test(hostname);
  if (protocol !== 'http:' || !privateIp) return config;

  // Allow the test APK to use the configured LAN API while keeping other hosts HTTPS-only.
  config = withAndroidManifest(config, (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    application.$['android:networkSecurityConfig'] = '@xml/cleaning_plan_network_security';
    return mod;
  });

  return withDangerousMod(config, ['android', (mod) => {
    const resources = join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
    mkdirSync(resources, { recursive: true });
    writeFileSync(join(resources, 'cleaning_plan_network_security.xml'), `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">${hostname}</domain>
  </domain-config>
</network-security-config>
`);
    return mod;
  }]);
};
