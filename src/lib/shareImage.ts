import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import type { HostInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { err, ok, type Result } from './result';

export type ShareError = 'unavailable' | 'failed';

/**
 * Captures a view as a PNG and opens the phone's share sheet (S16 certificate). Nothing is sent
 * anywhere by the app itself; the user picks where it goes.
 */
export async function shareViewAsImage(
  view: RefObject<HostInstance | null>,
  dialogTitle: string,
): Promise<Result<null, ShareError>> {
  try {
    if (!view.current || !(await Sharing.isAvailableAsync())) return err('unavailable');
    const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' });
    await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle, UTI: 'public.png' });
    return ok(null);
  } catch {
    return err('failed');
  }
}
