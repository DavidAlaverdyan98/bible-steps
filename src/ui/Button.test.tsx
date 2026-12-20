import { render, screen, userEvent } from '@testing-library/react-native';

import { moments } from '@/lib/moments';
import { Button } from './Button';

describe('Button', () => {
  it('is a button with its label and calls onPress', async () => {
    const onPress = jest.fn();
    await render(<Button label="Check" onPress={onPress} />);
    await userEvent.press(screen.getByRole('button', { name: 'Check' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('D91: only active main actions without dedicated feedback play the button cue', async () => {
    const sound = jest.spyOn(moments, 'button');
    try {
      const view = await render(<Button label="Start" onPress={jest.fn()} />);
      await userEvent.press(screen.getByRole('button', { name: 'Start' }));
      await view.rerender(<Button label="Check" onPress={jest.fn()} pressSound={false} />);
      await userEvent.press(screen.getByRole('button', { name: 'Check' }));
      await view.rerender(<Button label="Start" onPress={jest.fn()} disabled />);
      await userEvent.press(screen.getByRole('button', { name: 'Start' }));
      expect(sound).toHaveBeenCalledTimes(1);
    } finally {
      sound.mockRestore();
    }
  });

  it('does nothing and says so when disabled', async () => {
    const onPress = jest.fn();
    await render(<Button label="Check" onPress={onPress} disabled />);
    const button = screen.getByRole('button', { name: 'Check' });
    expect(button).toBeDisabled();
    await userEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('is busy and not pressable while loading', async () => {
    const onPress = jest.fn();
    await render(<Button label="Continue" onPress={onPress} loading />);
    const button = screen.getByRole('button', { name: 'Continue' });
    expect(button).toBeBusy();
    await userEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it.each(['primary', 'secondary', 'success', 'danger', 'ghost'] as const)(
    'renders the %s variant',
    async (variant) => {
      await render(<Button label="Go" onPress={() => {}} variant={variant} fullWidth />);
      expect(screen.getByText('Go')).toBeOnTheScreen();
    },
  );
});
