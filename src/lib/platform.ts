import { Capacitor } from '@capacitor/core';

export const isNativePlatform = () => Capacitor.isNativePlatform();

/**
 * Exports a JSON or CSV file cleanly on both desktop browsers and Android.
 * On Android WebView, blob <a download> often fails silently — so we write to
 * the app cache via @capacitor/filesystem and open the native Android share sheet.
 */
export async function exportTextFile(filename: string, content: string, mimeType: string): Promise<boolean> {
  if (isNativePlatform()) {
    try {
      const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
        import('@capacitor/filesystem'),
        import('@capacitor/share')
      ]);

      const result = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8
      });

      await Share.share({
        title: filename,
        text: `Minty export: ${filename}`,
        url: result.uri,
        dialogTitle: `Save or share ${filename}`
      });
      return true;
    } catch {
      return false;
    }
  }

  // Desktop / mobile web fallback
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/**
 * Attempts native Android BiometricPrompt (fingerprint / face unlock) when
 * running in Capacitor, falling back to browser WebAuthn on desktop/web.
 */
export async function tryBiometricUnlock(reason = 'Unlock Minty to view your finances'): Promise<{ ok: boolean; message?: string }> {
  if (isNativePlatform()) {
    try {
      const { NativeBiometric } = await import('@capgo/capacitor-native-biometric');
      const avail = await NativeBiometric.isAvailable();
      if (!avail.isAvailable) {
        return { ok: false, message: 'Biometric unlock is not set up on this device. Use your PIN.' };
      }
      await NativeBiometric.verifyIdentity({
        reason,
        title: 'Unlock Minty',
        subtitle: 'Verify your identity'
      });
      return { ok: true };
    } catch {
      return { ok: false, message: 'Biometric prompt cancelled or failed. Use your PIN.' };
    }
  }

  if (typeof window === 'undefined' || !window.PublicKeyCredential) {
    return { ok: false, message: 'Biometric unlock is not supported in this browser. Use your PIN.' };
  }

  try {
    const challenge = new Uint8Array(16);
    window.crypto.getRandomValues(challenge);
    await navigator.credentials.get({ publicKey: { challenge, timeout: 15000, userVerification: 'preferred' } });
    return { ok: true };
  } catch {
    return { ok: false, message: 'Biometric prompt cancelled or unavailable. Use your PIN.' };
  }
}

/**
 * Light haptic feedback on Android actions (safe no-op on desktop browsers).
 */
export async function triggerHaptic(type: 'light' | 'medium' = 'light') {
  if (!isNativePlatform()) return;
  try {
    const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
    await Haptics.impact({ style: type === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
  } catch {
    // ignore
  }
}

/**
 * Syncs Android StatusBar style/background with Minty's light/dark theme.
 */
export async function updateNativeStatusBar(isDark: boolean) {
  if (!isNativePlatform()) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setBackgroundColor({ color: isDark ? '#071913' : '#0F3D2E' });
    await StatusBar.setStyle({ style: Style.Dark });
  } catch {
    // ignore
  }
}

/**
 * Registers Android hardware back button handling and hides splash screen.
 */
export async function initNativeShell(onBackPressed: () => boolean) {
  if (!isNativePlatform()) return () => {};
  try {
    const [{ App: CapApp }, { SplashScreen }] = await Promise.all([
      import('@capacitor/app'),
      import('@capacitor/splash-screen')
    ]);
    await SplashScreen.hide().catch(() => undefined);

    const listener = await CapApp.addListener('backButton', ({ canGoBack }) => {
      const handled = onBackPressed();
      if (!handled && !canGoBack) {
        CapApp.exitApp();
      }
    });

    return () => {
      listener.remove();
    };
  } catch {
    return () => {};
  }
}
