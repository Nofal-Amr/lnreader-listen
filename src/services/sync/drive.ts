import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { list } from '@api/drive/request';
import { MMKVStorage } from '@utils/mmkv/mmkv';
import { captureLibrary, importLibrary } from './library';
import { mergeSnapshots, snapshotSchema } from './snapshot';

const prefix = 'Vonkai-sync-v1-';
const fileApi = 'https://www.googleapis.com/drive/v3/files';
const uploadApi = 'https://www.googleapis.com/upload/drive/v3/files';
const maxBytes = 25_000_000;
const deviceKey = 'VONKAI_SYNC_DEVICE';
let currentSync: Promise<number> | undefined;

function deviceName() {
  let id = MMKVStorage.getString(deviceKey);
  if (!id) {
    id =
      Date.now().toString(36) +
      '-' +
      Math.random().toString(36).slice(2) +
      Math.random().toString(36).slice(2);
    MMKVStorage.set(deviceKey, id);
  }
  return prefix + id + '.json';
}

async function synchronize() {
  const name = deviceName();
  const { accessToken } = await GoogleSignin.getTokens();
  const headers = { Authorization: `Bearer ${accessToken}` };
  const files = [];
  let pageToken: string | undefined;
  do {
    const page = await list({
      q: `trashed = false and name contains '${prefix}'`,
      pageSize: 100,
      pageToken,
    });
    if (page.incompleteSearch) {
      throw new Error('Google Drive returned an incomplete search. Try again.');
    }
    files.push(
      ...page.files.filter(
        f => f.name.startsWith(prefix) && f.name.endsWith('.json'),
      ),
    );
    pageToken = page.nextPageToken;
  } while (pageToken);

  const remote = [];
  for (const file of files) {
    const response = await fetch(
      `${fileApi}/${encodeURIComponent(file.id)}?alt=media`,
      { headers },
    );
    if (!response.ok) {
      throw new Error(`Cannot read sync file (${response.status})`);
    }
    const body = await response.text();
    if (body.length > maxBytes) throw new Error('Sync file is too large');
    remote.push(snapshotSchema.parse(JSON.parse(body)));
  }
  const merged = mergeSnapshots([await captureLibrary(), ...remote]);
  const payload = JSON.stringify(merged);
  if (payload.length > maxBytes) {
    throw new Error('Library is too large for beta sync');
  }
  await importLibrary(merged);
  // Each installation owns exactly one snapshot, so two phones never patch
  // the same remote file. The next sync reconciles concurrent changes.
  const own = files.find(f => f.name === name);
  let response: Response;
  if (own) {
    response = await fetch(
      `${uploadApi}/${encodeURIComponent(own.id)}?uploadType=media`,
      {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: payload,
      },
    );
  } else {
    const boundary = 'vonkai-' + Math.random().toString(36).slice(2);
    response = await fetch(uploadApi + '?uploadType=multipart', {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, mimeType: 'application/json' })}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${payload}\r\n--${boundary}--\r\n`,
    });
  }
  if (!response.ok) {
    throw new Error(
      `Local changes retained, but uploading sync failed (${response.status}). Retry.`,
    );
  }
  return merged.novels.length;
}

export function syncLibraryWithDrive() {
  if (!currentSync) {
    currentSync = synchronize().finally(() => {
      currentSync = undefined;
    });
  }
  return currentSync;
}
