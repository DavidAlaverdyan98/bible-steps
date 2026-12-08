import { render, screen, userEvent } from '@testing-library/react-native';

import { OptionCard, type OptionState } from './OptionCard';

const base = { text: 'Bethlehem', position: 2, total: 4, onPress: () => {} };

describe('OptionCard', () => {
  it('is a radio read as "<text>, option 2 of 4"', async () => {
    const onPress = jest.fn();
    await render(<OptionCard {...base} state="idle" onPress={onPress} />);
    const radio = screen.getByRole('radio', { name: 'Bethlehem, option 2 of 4' });
    expect(radio).not.toBeChecked();
    await userEvent.press(radio);
    expect(onPress).toHaveBeenCalled();
  });

  it('is checked when selected', async () => {
    await render(<OptionCard {...base} state="selected" />);
    expect(screen.getByRole('radio')).toBeChecked();
  });

  it.each<[OptionState, string, boolean]>([
    ['correct', 'Bethlehem, option 2 of 4, your answer, correct', true],
    ['wrong', 'Bethlehem, option 2 of 4, your answer, not right', true],
    ['answer', 'Bethlehem, option 2 of 4, the right answer', false],
  ])('says %s in words, not only colour', async (state, name, checked) => {
    await render(<OptionCard {...base} state={state} disabled />);
    const radio = screen.getByRole('radio', { name });
    expect(radio).toBeDisabled();
    if (checked) expect(radio).toBeChecked();
    else expect(radio).not.toBeChecked();
  });
});
