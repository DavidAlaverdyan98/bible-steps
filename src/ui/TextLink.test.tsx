import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { TextLink } from './TextLink';
import { sizes } from './tokens';

describe('TextLink', () => {
  it('is a quiet link with a full 48 dp touch target and no background', async () => {
    const onPress = jest.fn();
    await render(<TextLink label="Terms of use" onPress={onPress} />);
    const link = screen.getByRole('link', { name: 'Terms of use' });
    const style = StyleSheet.flatten(link.props.style) as Record<string, unknown>;
    expect(style.minHeight).toBe(sizes.touchTarget);
    expect(style.backgroundColor).toBeUndefined();
    expect(style.borderWidth).toBeUndefined();
    await fireEvent.press(link);
    expect(onPress).toHaveBeenCalled();
  });

  it('is read as busy and does nothing while it works', async () => {
    const onPress = jest.fn();
    await render(<TextLink label="Restore purchases" role="button" onPress={onPress} busy />);
    const button = screen.getByRole('button', { name: 'Restore purchases' });
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
