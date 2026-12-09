import { render, screen, userEvent } from '@testing-library/react-native';

import { Tile } from './Tile';

describe('Tile', () => {
  it('is a button with the label it is given, selected when picked', async () => {
    const onPress = jest.fn();
    await render(<Tile text="Ant" label="Ant, item 1 of 3" state="selected" onPress={onPress} />);
    const tile = screen.getByRole('button', { name: 'Ant, item 1 of 3' });
    expect(tile).toBeSelected();
    await userEvent.press(tile);
    expect(onPress).toHaveBeenCalled();
  });

  it('a locked (matched) tile can no longer be pressed', async () => {
    const onPress = jest.fn();
    await render(<Tile text="Ant" label="Ant, matched" state="locked" onPress={onPress} />);
    const tile = screen.getByRole('button', { name: 'Ant, matched' });
    expect(tile).toBeDisabled();
  });
});
