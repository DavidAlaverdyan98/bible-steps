import { useTranslation } from 'react-i18next';

import { useProgress } from '@/state/progress';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

/** D31: a failed device write is independent of D61's server verdict. */
export function LocalSaveWarning() {
  const { t } = useTranslation();
  const { failed, retry } = useProgress.disk();
  if (!failed) return null;
  return (
    <Card>
      <Text color="errorText" accessibilityRole="alert" accessibilityLiveRegion="polite">
        {t('lesson.localSaveFailed')}
      </Text>
      <Button
        variant="secondary"
        label={t('lesson.retrySave')}
        onPress={() => void retry()}
        fullWidth
      />
    </Card>
  );
}
