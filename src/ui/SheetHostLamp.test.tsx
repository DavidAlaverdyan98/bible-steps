import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { LampStyleProvider, useLampStyle } from './hero/LampStyleContext';
import { SheetHost, SheetLayer } from './SheetHost';

function Probe() {
  return <Text testID="lamp">{useLampStyle()}</Text>;
}

it('D92: a sheet wears the lamp of the screen that opened it, not the root one', async () => {
  await render(
    <LampStyleProvider lamp="apricot">
      <SheetHost>
        <LampStyleProvider lamp="original">
          <SheetLayer visible render={() => <Probe />} />
        </LampStyleProvider>
      </SheetHost>
    </LampStyleProvider>,
  );
  expect(screen.getByTestId('lamp').props.children).toBe('original');
});
