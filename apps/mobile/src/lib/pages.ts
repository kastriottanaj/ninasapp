import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { apiBaseUrl } from '@/api/config';
import { c } from '@/theme';

/**
 * Nina’s privacy policy and support page. The API serves both (/privacy/ and /support/), and the
 * App Store and Google Play listings link to the same addresses. Both stores require the privacy
 * policy to be reachable inside the app as well.
 */
export type PublicPage = 'privacy' | 'support';

export function publicPageUrl(page: PublicPage, base: string = apiBaseUrl()): string {
  return `${base.replace(/\/$/, '')}/${page}/`;
}

/** Opens the page in the in-app browser (Safari on iOS, Custom Tabs on Android), else the system browser. */
export async function openPublicPage(page: PublicPage): Promise<void> {
  const url = publicPageUrl(page);
  try {
    await WebBrowser.openBrowserAsync(url, {
      controlsColor: c.forest,
      toolbarColor: c.cream,
      dismissButtonStyle: 'close',
      showTitle: true,
    });
  } catch {
    await Linking.openURL(url).catch(() => undefined);
  }
}
