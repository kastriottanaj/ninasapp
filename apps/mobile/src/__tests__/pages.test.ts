import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { callRestaurant, openPublicPage, publicPageUrl } from '@/lib/pages';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

describe('public pages (privacy policy and support)', () => {
  const previous = process.env.EXPO_PUBLIC_API_URL;
  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.com';
    jest.mocked(WebBrowser.openBrowserAsync).mockReset();
  });
  afterAll(() => {
    process.env.EXPO_PUBLIC_API_URL = previous;
  });

  it('builds the addresses from the API address', () => {
    expect(publicPageUrl('privacy')).toBe('https://api.example.com/privacy/');
    expect(publicPageUrl('support', 'http://192.168.1.20:8000/')).toBe('http://192.168.1.20:8000/support/');
  });

  it('opens the page in the in-app browser', async () => {
    jest.mocked(WebBrowser.openBrowserAsync).mockResolvedValue({ type: 'dismiss' } as never);
    await openPublicPage('privacy');
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://api.example.com/privacy/', expect.objectContaining({ dismissButtonStyle: 'close' }));
  });

  it('falls back to the system browser when no in-app browser is available', async () => {
    jest.mocked(WebBrowser.openBrowserAsync).mockRejectedValue(new Error('No matching browser activity found'));
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openPublicPage('support');
    expect(openURL).toHaveBeenCalledWith('https://api.example.com/support/');
  });
});

describe('calling the restaurant', () => {
  it('opens the phone app with the number', () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    callRestaurant('+38348111011');
    expect(openURL).toHaveBeenCalledWith('tel:+38348111011');
  });
});
