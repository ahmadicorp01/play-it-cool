import { Capacitor } from '@capacitor/core';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar } from '@capacitor/status-bar';

/**
 * Configures native Android / iOS Capacitor shell when running as a packaged app:
 * - Locks screen orientation to landscape
 * - Hides the native status bar for full-bleed mobile gameplay
 * Safely no-ops on desktop/mobile web browsers.
 */
export async function initCapacitorPlatform(): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }

  try {
    await ScreenOrientation.lock({ orientation: 'landscape' });
  } catch {
    // Ignore on platforms that disallow programmatic orientation lock
  }

  try {
    await StatusBar.hide();
  } catch {
    // Ignore if status bar plugin is unavailable
  }
}
