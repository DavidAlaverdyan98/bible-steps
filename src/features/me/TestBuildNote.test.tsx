import { render, screen } from '@testing-library/react-native';

import { i18n } from '@/i18n';

import { TestBuildNote } from './TestBuildNote';

describe('test version note (D102)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('D102: a store-test build says it is a test version on the test server', async () => {
    await render(<TestBuildNote storeTest />);
    expect(screen.getByText('Test version · test server')).toBeOnTheScreen();
  });

  it('D102: other builds show nothing', async () => {
    await render(<TestBuildNote storeTest={false} />);
    expect(screen.queryByText('Test version · test server')).toBeNull();
  });
});
