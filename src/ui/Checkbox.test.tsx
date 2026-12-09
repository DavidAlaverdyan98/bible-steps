import { render, screen, userEvent } from '@testing-library/react-native';

import { Checkbox } from './Checkbox';

describe('Checkbox', () => {
  it('is a checkbox named by its label that toggles', async () => {
    const onChange = jest.fn();
    await render(<Checkbox label="I am 16 or older" checked={false} onChange={onChange} />);
    const box = screen.getByRole('checkbox', { name: 'I am 16 or older' });
    expect(box).not.toBeChecked();
    await userEvent.press(box);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('shows checked, and its link is a separate link', async () => {
    const onLink = jest.fn();
    const onChange = jest.fn();
    await render(
      <Checkbox
        label="I accept the terms"
        checked
        onChange={onChange}
        link={{ label: 'Terms', onPress: onLink }}
      />,
    );
    expect(screen.getByRole('checkbox')).toBeChecked();
    await userEvent.press(screen.getByRole('link', { name: 'Terms' }));
    expect(onLink).toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });
});
