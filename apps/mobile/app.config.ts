import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * One config, three variants (APP_VARIANT = development | preview | production), so the three
 * builds install side by side on one phone. Identifiers are provisional: confirm them with the
 * owner before the first store upload, because they cannot change after release.
 */
type Variant = 'development' | 'preview' | 'production';

const variant = (process.env.APP_VARIANT ?? 'development') as Variant;
if (!['development', 'preview', 'production'].includes(variant)) {
  throw new Error(`Unknown APP_VARIANT "${variant}"`);
}

const BASE_ID = 'com.ninas.customer'; // provisional

// The EAS project (expo.dev/accounts/kastriottanajs-team/projects/ninas). Neither value is a
// secret. EXPO_OWNER and EAS_PROJECT_ID override them, e.g. after the project moves to Nina’s.
const EXPO_OWNER = process.env.EXPO_OWNER || 'kastriottanajs-team';
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID || 'e030253a-bc64-4361-a59f-43c4fb02fa8f';
const VARIANTS: Record<Variant, { name: string; id: string; scheme: string }> = {
  development: { name: 'Nina’s Dev', id: `${BASE_ID}.dev`, scheme: 'ninas-dev' },
  preview: { name: 'Nina’s Preview', id: `${BASE_ID}.preview`, scheme: 'ninas-preview' },
  production: { name: 'Nina’s', id: BASE_ID, scheme: 'ninas' },
};

const VERSION = '1.0.0';
const IOS_BUILD_NUMBER = '1';
const ANDROID_VERSION_CODE = 1;
const FOREST = '#113E2B';
const CREAM = '#FAF6EE';

const LOCATION_PURPOSE =
  'Nina’s e përdor lokacionin tënd vetëm kur prek “Përdor lokacionin tim”, për ta vendosur pikën e dërgesës në hartë. Lokacioni nuk ndiqet në sfond.';

// Development and preview builds may talk to an API on the local network over plain HTTP.
const allowLocalHttp = variant !== 'production';

// Preview and production builds carry a fixed API address (EAS environment variable or shell),
// and production must use HTTPS and a licensed map tile provider. Fail the build, not the guest.
// `expo config` only reads the config: EAS CLI reads it once before it has loaded the EAS
// environment's variables, so reading never fails. Every command that builds does: prebuild,
// export, run and the builds on EAS.
const readingOnly = process.argv.slice(2).includes('config');
function requireForBuild(ok: boolean, message: string) {
  if (!ok && !readingOnly) throw new Error(message);
}
if (variant !== 'development') {
  const api = process.env.EXPO_PUBLIC_API_URL ?? '';
  requireForBuild(/^https?:\/\/\S+$/.test(api), `APP_VARIANT=${variant} needs EXPO_PUBLIC_API_URL (see docs/builds.md).`);
  requireForBuild(variant !== 'production' || api.startsWith('https://'), 'Production builds need an https:// EXPO_PUBLIC_API_URL.');
  const tiles = process.env.EXPO_PUBLIC_MAP_TILE_URL ?? '';
  requireForBuild(
    variant !== 'production' || (tiles.startsWith('https://') && !tiles.includes('tile.openstreetmap.org')),
    'Production builds need EXPO_PUBLIC_MAP_TILE_URL from a tile provider with a usage agreement.',
  );
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const v = VARIANTS[variant];
  return {
    ...config,
    name: v.name,
    slug: 'ninas',
    owner: EXPO_OWNER,
    version: VERSION,
    orientation: 'portrait',
    icon: './assets/brand/icon.png',
    scheme: v.scheme,
    userInterfaceStyle: 'light',
    backgroundColor: CREAM,
    primaryColor: FOREST,
    ios: {
      bundleIdentifier: v.id,
      buildNumber: IOS_BUILD_NUMBER,
      supportsTablet: false,
      config: { usesNonExemptEncryption: false },
      infoPlist: {
        CFBundleDevelopmentRegion: 'sq',
        CFBundleAllowMixedLocalizations: true,
        NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: allowLocalHttp },
        ...(allowLocalHttp ? { NSLocalNetworkUsageDescription: 'Lidhja me serverin e testimit në rrjetin lokal.' } : {}),
      },
      privacyManifests: {
        NSPrivacyTracking: false,
        NSPrivacyTrackingDomains: [],
        NSPrivacyCollectedDataTypes: [
          { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeName', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
          { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePhoneNumber', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
          { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePreciseLocation', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
          { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePhysicalAddress', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
          { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePurchaseHistory', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
          // The optional note to the restaurant.
          { NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeOtherUserContent', NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'] },
        ],
        // Required-reason APIs used by React Native and the Expo modules in this app.
        NSPrivacyAccessedAPITypes: [
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['0A2A.1', '3B52.1', 'C617.1'] },
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
          { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'] },
        ],
      },
    },
    android: {
      package: v.id,
      versionCode: ANDROID_VERSION_CODE,
      adaptiveIcon: {
        foregroundImage: './assets/brand/adaptive-foreground.png',
        monochromeImage: './assets/brand/adaptive-monochrome.png',
        backgroundColor: FOREST,
      },
      // Foreground location only: never ask for background access.
      blockedPermissions: [
        'android.permission.ACCESS_BACKGROUND_LOCATION',
        'android.permission.FOREGROUND_SERVICE_LOCATION',
        'android.permission.RECORD_AUDIO',
        'android.permission.SYSTEM_ALERT_WINDOW',
        // The app never reads or writes shared storage.
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        // expo-secure-store adds these for fingerprint-protected items, which the app never uses.
        'android.permission.USE_BIOMETRIC',
        'android.permission.USE_FINGERPRINT',
      ],
      predictiveBackGestureEnabled: false,
      allowBackup: false, // guest receipt tokens stay on this device
    },
    web: { output: 'single', favicon: './assets/brand/favicon.png', bundler: 'metro' },
    plugins: [
      'expo-router',
      // The development launcher runs in debug builds only. Its exp+ninas link (the QR code from
      // `npx expo start`) belongs to Nina’s Dev alone, so it never opens the preview or store app.
      ['expo-dev-client', { addGeneratedScheme: variant === 'development' }],
      [
        'expo-splash-screen',
        { backgroundColor: FOREST, image: './assets/brand/splash-wordmark.png', imageWidth: 220, resizeMode: 'contain' },
      ],
      'expo-secure-store',
      [
        'expo-location',
        {
          locationWhenInUsePermission: LOCATION_PURPOSE,
          locationAlwaysAndWhenInUsePermission: false,
          locationAlwaysPermission: false,
          locationFullAccuracyPermission: false,
          motionUsagePermission: false,
          isIosBackgroundLocationEnabled: false,
          isAndroidBackgroundLocationEnabled: false,
          isAndroidForegroundServiceEnabled: false,
          isAndroidMotionActivityEnabled: false,
        },
      ],
      ['expo-build-properties', { android: { usesCleartextTraffic: allowLocalHttp } }],
    ],
    experiments: { typedRoutes: true, reactCompiler: true },
    extra: { variant, eas: { projectId: EAS_PROJECT_ID } },
  };
};
