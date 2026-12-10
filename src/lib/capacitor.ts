import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export async function syncCapacitorStatusBarTheme(mode: 'dark' | 'light'): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform()) return;
    await Promise.allSettled([
      StatusBar.setStyle({ style: mode === 'light' ? Style.Light : Style.Dark }),
      StatusBar.setBackgroundColor({ color: mode === 'light' ? '#ffffff' : '#000000' }),
    ]);
  } catch {
    // No-op in web browsers / SSR
  }
}

export async function initCapacitorNativeUI(): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform()) return;

    let initialMode: 'dark' | 'light' = 'dark';
    try {
      if (localStorage.getItem('kurostream_theme_mode_v1') === 'light') {
        initialMode = 'light';
      }
    } catch {
      // ignore storage errors
    }

    await Promise.allSettled([
      StatusBar.setOverlaysWebView({ overlay: false }),
      StatusBar.setStyle({ style: initialMode === 'light' ? Style.Light : Style.Dark }),
      StatusBar.setBackgroundColor({ color: initialMode === 'light' ? '#ffffff' : '#000000' }),
      SplashScreen.hide({ fadeOutDuration: 150 }),
    ]);
  } catch {
    // No-op in web browsers / SSR
  }
}
