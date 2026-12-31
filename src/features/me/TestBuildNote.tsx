import { useTranslation } from 'react-i18next';

import { env } from '@/config/env';
import { Badge } from '@/ui/Badge';

/**
 * D102: store-test builds (Play internal testing, TestFlight) say on Me and in Settings that they
 * are a test version on the test server, so one can't pass for the real app. Other builds: nothing.
 */
export function TestBuildNote({ storeTest = env.storeTest }: { storeTest?: boolean }) {
  const { t } = useTranslation();
  return storeTest ? <Badge label={t('me.testBuild')} tone="info" /> : null;
}
