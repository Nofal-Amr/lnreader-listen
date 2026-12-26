import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { MMKVStorage } from '@utils/mmkv/mmkv';
import { syncLibraryWithDrive } from './drive';

const accountKey = 'VONKAI_AUTO_SYNC_ACCOUNT';
const scope = 'https://www.googleapis.com/auth/drive.file';
let lastAttempt = 0;
let running: Promise<boolean> | undefined;

export function isAutoSyncEnabled() {
  return Boolean(MMKVStorage.getString(accountKey));
}

export function setAutoSyncEnabled(enabled: boolean) {
  if (!enabled) {
    MMKVStorage.remove(accountKey);
    return;
  }
  const current = GoogleSignin.getCurrentUser();
  if (!current?.scopes.includes(scope)) {
    throw new Error('Sign in to Google Drive first');
  }
  MMKVStorage.set(accountKey, current.user.id);
  lastAttempt = 0;
}

// Foreground library only; never import while the reader is actively open.
// Explicit opt-in is tied to the account that granted consent.
export function syncOnLibraryFocus(): Promise<boolean> {
  const account = MMKVStorage.getString(accountKey);
  if (!account) return Promise.resolve(false);
  if (running) return running;
  if (Date.now() - lastAttempt < 60_000) return Promise.resolve(false);
  lastAttempt = Date.now();
  running = (async () => {
    GoogleSignin.configure({ scopes: [scope] });
    if (!GoogleSignin.getCurrentUser() && GoogleSignin.hasPreviousSignIn()) {
      await GoogleSignin.signInSilently();
    }
    const user = GoogleSignin.getCurrentUser();
    if (user?.user.id !== account || !user.scopes.includes(scope)) return false;
    await syncLibraryWithDrive();
    return true;
  })()
    .catch(() => false)
    .finally(() => {
      running = undefined;
    });
  return running;
}
