import * as Sharing from 'expo-sharing';
import type { HostInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { shareViewAsImage } from './shareImage';

jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));

const available = jest.mocked(Sharing.isAvailableAsync);
const shareAsync = jest.mocked(Sharing.shareAsync);
const capture = jest.mocked(captureRef);
const view = { current: {} as HostInstance };

describe('shareViewAsImage', () => {
  beforeEach(() => {
    available.mockResolvedValue(true);
    capture.mockResolvedValue('file:///tmp/certificate.png');
    shareAsync.mockResolvedValue(undefined);
  });

  it('S16: captures the certificate as a PNG and opens the share sheet', async () => {
    expect(await shareViewAsImage(view, 'Share your certificate')).toEqual({
      ok: true,
      value: null,
    });
    expect(capture).toHaveBeenCalledWith(view, { format: 'png', quality: 1, result: 'tmpfile' });
    expect(shareAsync).toHaveBeenCalledWith('file:///tmp/certificate.png', {
      mimeType: 'image/png',
      dialogTitle: 'Share your certificate',
      UTI: 'public.png',
    });
  });

  it('S16: no share sheet on this phone, or a failure, is reported, never thrown', async () => {
    available.mockResolvedValue(false);
    expect(await shareViewAsImage(view, 'x')).toEqual({ ok: false, error: 'unavailable' });
    available.mockResolvedValue(true);
    capture.mockRejectedValue(new Error('native'));
    expect(await shareViewAsImage(view, 'x')).toEqual({ ok: false, error: 'failed' });
    expect(await shareViewAsImage({ current: null }, 'x')).toEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});
