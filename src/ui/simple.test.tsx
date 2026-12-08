import { render, screen, userEvent } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';

import { Badge } from './Badge';
import { Card } from './Card';
import { IconButton } from './IconButton';
import { LevelBanner } from './LevelBanner';
import { ListItem } from './ListItem';
import { Screen } from './Screen';
import { SpeechBubble } from './SpeechBubble';
import { StreakChip } from './StreakChip';

describe('Screen', () => {
  it('shows its content and footer, scrolling or not', async () => {
    await render(
      <Screen scroll footer={<RNText>Footer</RNText>}>
        <RNText>Body</RNText>
      </Screen>,
    );
    expect(screen.getByText('Body')).toBeOnTheScreen();
    expect(screen.getByText('Footer')).toBeOnTheScreen();
    await render(
      <Screen>
        <RNText>Still</RNText>
      </Screen>,
    );
    expect(screen.getByText('Still')).toBeOnTheScreen();
  });
});

describe('Card', () => {
  it('is static by default', async () => {
    await render(
      <Card>
        <RNText>Inside</RNText>
      </Card>,
    );
    expect(screen.getByText('Inside')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is a button when it has onPress', async () => {
    const onPress = jest.fn();
    await render(
      <Card onPress={onPress} accessibilityLabel="Simple Bible">
        <RNText>Simple Bible</RNText>
      </Card>,
    );
    await userEvent.press(screen.getByRole('button', { name: 'Simple Bible' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('IconButton', () => {
  it('always has a label', async () => {
    const onPress = jest.fn();
    await render(<IconButton icon="close" label="Close" onPress={onPress} />);
    await userEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('Badge', () => {
  it('shows its words', async () => {
    await render(<Badge label="Draft" />);
    expect(screen.getByText('Draft')).toBeOnTheScreen();
  });
});

describe('StreakChip', () => {
  it.each([
    [1, 'Streak: 1 day'],
    [5, 'Streak: 5 days'],
  ])('reads %i as "%s"', async (days, label) => {
    await render(<StreakChip days={days} />);
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
    expect(screen.getByText(String(days))).toBeOnTheScreen();
  });
});

describe('LevelBanner', () => {
  it('is a heading with the level number and title', async () => {
    await render(<LevelBanner courseId="simple-bible" level={1} title="The life of Jesus" />);
    expect(screen.getByRole('header', { name: 'Level 1 · The life of Jesus' })).toBeOnTheScreen();
  });
});

describe('SpeechBubble', () => {
  it('shows the line as real text', async () => {
    await render(<SpeechBubble text="You got it!" />);
    expect(screen.getByText('You got it!')).toBeOnTheScreen();
  });
});

describe('ListItem', () => {
  it('is a button with title and subtitle', async () => {
    const onPress = jest.fn();
    await render(<ListItem title="Daily goal" subtitle="10 minutes" onPress={onPress} />);
    await userEvent.press(screen.getByRole('button', { name: 'Daily goal, 10 minutes' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('has a labelled switch', async () => {
    const onChange = jest.fn();
    await render(<ListItem title="Sound effects" toggle={{ value: true, onChange }} />);
    expect(screen.getByRole('switch', { name: 'Sound effects' })).toBeChecked();
  });

  it('can be plain text', async () => {
    await render(<ListItem title="Version" subtitle="1.0.0" />);
    expect(screen.getByText('1.0.0')).toBeOnTheScreen();
  });
});
