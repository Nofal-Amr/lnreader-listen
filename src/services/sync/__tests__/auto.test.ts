import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { syncLibraryWithDrive } from '../drive';
import { setAutoSyncEnabled, syncOnLibraryFocus } from '../auto';

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    getCurrentUser: jest.fn(),
    hasPreviousSignIn: jest.fn(() => false),
    signInSilently: jest.fn(),
  },
}));
jest.mock('@utils/mmkv/mmkv', () => {
  const values = new Map<string, string>();
  return {
    MMKVStorage: {
      getString: (key: string) => values.get(key),
      set: (key: string, value: string) => values.set(key, value),
      remove: (key: string) => values.delete(key),
    },
  };
});
jest.mock('../drive', () => ({ syncLibraryWithDrive: jest.fn(async () => 1) }));

const current = GoogleSignin.getCurrentUser as jest.Mock;
const sync = syncLibraryWithDrive as jest.Mock;
const account = (id: string) => ({
  user: { id },
  scopes: ['https://www.googleapis.com/auth/drive.file'],
});

beforeEach(() => {
  setAutoSyncEnabled(false);
  current.mockReturnValue(account('owner'));
  sync.mockClear();
});

it('never syncs before explicit opt-in', async () => {
  expect(await syncOnLibraryFocus()).toBe(false);
  expect(sync).not.toHaveBeenCalled();
});

it('syncs on the same account and rate-limits repeated focus', async () => {
  setAutoSyncEnabled(true);
  expect(await syncOnLibraryFocus()).toBe(true);
  expect(await syncOnLibraryFocus()).toBe(false);
  expect(sync).toHaveBeenCalledTimes(1);
});

it('does not upload personal data to a newly selected account', async () => {
  setAutoSyncEnabled(true);
  current.mockReturnValue(account('another-account'));
  expect(await syncOnLibraryFocus()).toBe(false);
  expect(sync).not.toHaveBeenCalled();
});
