import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type HostInstance } from 'react-native';

import { moments } from '@/lib/moments';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Confetti } from '@/ui/Confetti';
import { EmptyState } from '@/ui/EmptyState';
import { Hero } from '@/ui/hero/Hero';
import { HeroStreakProvider } from '@/ui/hero/HeroStreak';
import { HERO_MOODS } from '@/ui/hero/moods';
import { IconButton } from '@/ui/IconButton';
import { ListItem } from '@/ui/ListItem';
import { OptionCard, type OptionState } from '@/ui/OptionCard';
import { MilestoneStone } from '@/ui/PathStone';
import { ProgressBar } from '@/ui/ProgressBar';
import { ProgressRing } from '@/ui/ProgressRing';
import { Sheet } from '@/ui/Sheet';
import { SpeechBubble } from '@/ui/SpeechBubble';
import { StreakChip } from '@/ui/StreakChip';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { FeedbackSheet } from '../lesson/FeedbackSheet';
import type { Checked } from '../lesson/useLessonPlayer';
import { RoadSample } from './RoadSample';

/* The component gallery's content (S25, development only). Section names are component names. */

export function Section({ name, children }: { name: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="caption" color="textMuted">
        {name}
      </Text>
      {children}
    </View>
  );
}

export function TextAndButtons() {
  const { t } = useTranslation();
  const noop = () => {};
  return (
    <>
      <Section name="Text">
        <Text variant="display">+4</Text>
        <Text variant="title">{t('dev.sampleTitle')}</Text>
        <Text variant="heading">{t('dev.sampleLesson')}</Text>
        <Text variant="prompt">{t('dev.sampleLevel')}</Text>
        <Text>{t('dev.sampleMixed')}</Text>
        <Text variant="label">{t('dev.sampleGoal')}</Text>
        <Text variant="caption" color="textMuted">
          {t('dev.sampleGoalValue')}
        </Text>
      </Section>
      <Section name="Button">
        <Button label={t('dev.primary')} onPress={noop} fullWidth />
        <Button label={t('dev.secondary')} onPress={noop} variant="secondary" fullWidth />
        <Button label={t('dev.success')} onPress={noop} variant="success" fullWidth />
        <Button label={t('dev.danger')} onPress={noop} variant="danger" fullWidth />
        <Button label={t('dev.ghost')} onPress={noop} variant="ghost" fullWidth />
        <Button label={t('dev.disabled')} onPress={noop} disabled fullWidth />
        <Button label={t('common.loading')} onPress={noop} loading fullWidth />
      </Section>
      <Section name="IconButton · Badge · StreakChip">
        <View style={styles.row}>
          <IconButton icon="close" label={t('common.close')} onPress={noop} />
          <IconButton icon="settings" label={t('dev.settings')} onPress={noop} />
          <StreakChip days={5} />
        </View>
        <View style={styles.row}>
          <Badge label={t('ui.badge.draft')} />
          <Badge label={t('ui.badge.notTranslated')} tone="info" />
          <Badge label={t('ui.badge.locked')} />
        </View>
      </Section>
    </>
  );
}

export function Learning() {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const options = [t('dev.sampleOption1'), t('dev.sampleOption2'), t('dev.sampleOption3')];
  const stateOf = (i: number): OptionState => {
    if (!checked) return chosen === i ? 'selected' : 'idle';
    if (i === 0) return chosen === 0 ? 'correct' : 'answer';
    return chosen === i ? 'wrong' : 'idle';
  };
  return (
    <>
      <Section name="Card">
        <Card>
          <Text variant="heading">{t('dev.sampleLesson')}</Text>
          <Text color="textMuted">{t('dev.sampleMixed')}</Text>
        </Card>
        <Card onPress={() => {}} accessibilityLabel={t('dev.sampleLesson')}>
          <Text variant="heading">{t('dev.sampleLesson')}</Text>
        </Card>
      </Section>
      <Section name="OptionCard">
        {options.map((text, i) => (
          <OptionCard
            key={text}
            text={text}
            position={i + 1}
            total={options.length}
            state={stateOf(i)}
            disabled={checked}
            onPress={() => {
              moments.select();
              setChosen(i);
            }}
          />
        ))}
        <Button
          label={checked ? t('common.continue') : t('common.check')}
          disabled={chosen === null}
          onPress={() => {
            if (checked) {
              setChecked(false);
              setChosen(null);
            } else {
              if (chosen === 0) moments.correct();
              else moments.wrong();
              setChecked(true);
            }
          }}
          fullWidth
        />
      </Section>
      <Section name="ProgressBar · ProgressRing">
        <ProgressBar done={3} total={7} courseId="simple-bible" />
        <View style={styles.row}>
          <ProgressRing minutes={6} goal={10} />
          <ProgressRing minutes={12} goal={10} />
        </View>
      </Section>
      <Section name="LevelBanner · RoadLamp · Sunrise">
        <RoadSample />
        <MilestoneStone courseId="simple-bible" />
      </Section>
    </>
  );
}

export function HeroAndFeedback() {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState(false);
  const [checked, setChecked] = useState<Checked | null>(null);
  const showFeedback = (correct: boolean) =>
    setChecked({
      moment: correct ? moments.correct() : moments.wrong(),
      feedback: {
        exerciseId: 'sample-gap',
        correct,
        correctResponse: { type: 'fill_gap', choice: 0 },
        explain: t('dev.sampleExplanation'),
        willRepeat: false,
        rightInARow: correct ? 1 : 0,
      },
    });
  const [burst, setBurst] = useState(0);
  const continueRef = useRef<HostInstance>(null);
  return (
    <>
      <Section name="Hero">
        <View style={styles.wrap}>
          {HERO_MOODS.map((mood) => (
            <View key={mood} style={styles.mood}>
              <Hero mood={mood} size="m" />
              <Text variant="caption" color="textMuted">
                {mood}
              </Text>
            </View>
          ))}
        </View>
        <Hero mood="wave" size="l" say={t('hero.wave.1')} />
        {/* D36: the flame at 0, 3, 30 and 100 streak days (docs/hero/hero-streak-*.svg). */}
        <View style={styles.wrap}>
          {[0, 3, 30, 100].map((days) => (
            <View key={days} style={styles.mood}>
              <HeroStreakProvider value={{ streak: days }}>
                <Hero mood="idle" size="m" />
              </HeroStreakProvider>
              <Text variant="caption" color="textMuted">
                {days}
              </Text>
            </View>
          ))}
        </View>
      </Section>
      <Section name="SpeechBubble · EmptyState">
        <SpeechBubble text={t('hero.correct.1')} />
        <EmptyState line={t('dev.sampleEmpty')} />
      </Section>
      <Section name="ListItem">
        <ListItem
          title={t('dev.sampleGoal')}
          subtitle={t('dev.sampleGoalValue')}
          onPress={() => {}}
        />
        <SoundToggle label={t('dev.sampleSound')} />
      </Section>
      <Section name="Sheet · Confetti">
        <Button
          label={t('dev.openSheet')}
          variant="secondary"
          onPress={() => setSheet(true)}
          fullWidth
        />
        <Button
          label={t('dev.openSuccessSheet')}
          variant="correct"
          onPress={() => showFeedback(true)}
          fullWidth
        />
        <Button
          label={t('dev.openErrorSheet')}
          variant="acknowledge"
          onPress={() => showFeedback(false)}
          fullWidth
        />
        <Button
          label={t('dev.confetti')}
          variant="secondary"
          onPress={() => {
            moments.lessonComplete(4);
            setBurst((b) => b + 1);
          }}
          fullWidth
        />
      </Section>
      <Confetti burstKey={burst} />
      <FeedbackSheet
        checked={checked}
        rightAnswer={t('dev.sampleGapOptions1')}
        onContinue={() => setChecked(null)}
      />
      <Sheet visible={sheet} onRequestClose={() => setSheet(false)} focusRef={continueRef}>
        <Text variant="heading">{t('dev.sampleTitle')}</Text>
        <Text>{t('dev.sampleSheet')}</Text>
        <View ref={continueRef} collapsable={false}>
          <Button label={t('common.continue')} onPress={() => setSheet(false)} fullWidth />
        </View>
      </Sheet>
    </>
  );
}

function SoundToggle({ label }: { label: string }) {
  const [on, setOn] = useState(true);
  return <ListItem title={label} toggle={{ value: on, onChange: setOn }} />;
}

const styles = StyleSheet.create({
  section: { gap: spacing.m },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.l },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.l, justifyContent: 'center' },
  mood: { alignItems: 'center', gap: spacing.xs },
});
