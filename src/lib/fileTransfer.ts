import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { downloadTextFile } from './fileDownload';

export interface SaveTextFileOptions {
  content: string;
  filename: string;
  mimeType: string;
  /** Apple Uniform Type Identifier for iOS/iPadOS share sheets (e.g. 'com.apple.ical.ics'). */
  uti?: string;
  dialogTitle?: string;
}

export interface SaveTextFileResult {
  ok: boolean;
  method: 'download' | 'share' | 'unavailable';
}

/**
 * Saves or hands off a generated text file (.json, .csv, .ics) across Web,
 * iOS, iPadOS, and Android:
 * - Web: triggers a browser download.
 * - Native phones/tablets: writes to app cache and opens the OS share sheet
 *   with the proper MIME type and Apple UTI so Files, Calendar, Excel, etc.
 *   receive a real file rather than plain text.
 */
export async function saveOrShareTextFile({
  content,
  filename,
  mimeType,
  uti,
  dialogTitle,
}: SaveTextFileOptions): Promise<SaveTextFileResult> {
  if (Platform.OS === 'web') {
    const saved = downloadTextFile(content, filename, `${mimeType};charset=utf-8`);
    return { ok: saved, method: saved ? 'download' : 'unavailable' };
  }

  try {
    const available = await Sharing.isAvailableAsync();
    if (!available) {
      return { ok: false, method: 'unavailable' };
    }
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '-');
    const file = new File(Paths.cache, safeName);
    if (file.exists) {
      file.delete();
    }
    file.create({ overwrite: true });
    await file.write(content);
    await Sharing.shareAsync(file.uri, {
      mimeType,
      UTI: uti,
      dialogTitle,
    });
    return { ok: true, method: 'share' };
  } catch {
    return { ok: false, method: 'unavailable' };
  }
}

export type PickTextFileResult =
  | { status: 'picked'; name: string; content: string }
  | { status: 'canceled' }
  | { status: 'error'; error: string };

/**
 * Picks a JSON backup file on Web (desktop/tablet/mobile browsers) or native
 * iOS/iPadOS/Android and returns its UTF-8 text contents.
 */
export async function pickBackupJsonFile(): Promise<PickTextFileResult> {
  if (Platform.OS === 'web') {
    if (typeof document === 'undefined') {
      return { status: 'error', error: 'File picking is not available here.' };
    }
    return new Promise<PickTextFileResult>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json,text/plain';
      input.style.display = 'none';

      let settled = false;
      const finish = (result: PickTextFileResult) => {
        if (settled) return;
        settled = true;
        input.remove();
        resolve(result);
      };

      input.addEventListener('change', () => {
        const picked = input.files?.[0];
        if (!picked) {
          finish({ status: 'canceled' });
          return;
        }
        picked
          .text()
          .then((content) => finish({ status: 'picked', name: picked.name, content }))
          .catch(() => finish({ status: 'error', error: 'Couldn’t read that file.' }));
      });

      input.addEventListener('cancel', () => finish({ status: 'canceled' }));
      document.body.appendChild(input);
      input.click();
    });
  }

  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { status: 'canceled' };
    }
    const asset = result.assets[0];
    const file = new File(asset.uri);
    const content = await file.text();
    return { status: 'picked', name: asset.name || 'backup.json', content };
  } catch {
    return { status: 'error', error: 'Couldn’t open that file. Try pasting the backup instead.' };
  }
}
