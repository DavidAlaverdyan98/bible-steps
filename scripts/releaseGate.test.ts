import { fakeLesson, fakeRussianLessons, lessonPath } from '../src/content/fixtures';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  approvedSummary,
  buildProblems,
  easConfigProblems,
  gateRuns,
  TEST_SOURCE_FILE,
  TEST_SOURCE_GATES,
  TEST_SOURCE_MARKER,
  testPaymentRuleProblems,
  testSourceCheckRuns,
  testSourceProblems,
} from './releaseGate';
import { testPaymentsOn } from '../src/config/supportFlag';

describe('release gate (D99)', () => {
  it('D99: runs by hand always, and in EAS only for production builds', () => {
    expect(gateRuns(false, 'development')).toBe(true);
    expect(gateRuns(true, 'production')).toBe(true);
    // Unset means production (D27).
    expect(gateRuns(true, undefined)).toBe(true);
    expect(gateRuns(true, 'preview')).toBe(false);
    expect(gateRuns(true, 'development')).toBe(false);
  });

  it('D99: names every language for each course, so a missing one shows as 0', () => {
    const approved = (o: Record<string, unknown>) => fakeLesson({ status: 'approved', ...o });
    const lessons = [
      approved({ lang: 'en' }),
      approved({ lang: 'hy' }),
      fakeLesson({ lang: 'hy', id: 'fc-1-02', position: 2 }),
      ...fakeRussianLessons(),
    ];
    expect(approvedSummary(lessons.map((data) => ({ path: lessonPath(data), data })))).toEqual([
      'fake-course: hy 1, en 1, ru 0 approved',
    ]);
  });
});

describe('test payment source in release builds (D92, D106)', () => {
  const twin = (path: string) => path.replace(/\.(tsx?)$/, '.empty.$1');
  /** What Metro does (D106): devSupport.ts as is on preview, every other gate swapped. */
  const metro = (path: string, target: string) =>
    target === 'preview' && path === TEST_SOURCE_GATES[0] ? path : twin(path);
  const good = [
    { path: TEST_SOURCE_FILE, text: `export const TEST_SOURCE_MARKER = '${TEST_SOURCE_MARKER}';` },
    {
      path: TEST_SOURCE_GATES[0],
      text: "import { fakeSupportSource } from './fakeSupportSource';",
    },
    {
      path: TEST_SOURCE_GATES[1],
      text: "import { useFakeSupport } from '@/features/support/fakeSupportSource';",
    },
    { path: twin(TEST_SOURCE_GATES[0]), text: 'export const testSupportSource = null;' },
    {
      path: twin(TEST_SOURCE_GATES[1]),
      text: 'export function SupportDevPanel() { return null; }',
    },
    {
      path: 'src/features/support/payments.test.ts',
      text: "import { fakeOffers } from './fakeSupportSource';",
    },
    {
      path: 'src/features/support/useSupport.ts',
      text: "import { testSupportSource } from './devSupport';",
    },
  ];

  it('D92: runs by hand always, and in EAS for preview and production builds', () => {
    expect(testSourceCheckRuns(false, 'development')).toBe(true);
    expect(testSourceCheckRuns(true, 'preview')).toBe(true);
    expect(testSourceCheckRuns(true, 'production')).toBe(true);
    expect(testSourceCheckRuns(true, undefined)).toBe(true);
    expect(testSourceCheckRuns(true, 'development')).toBe(false);
  });

  it('D92: passes when only the two gates import it and Metro swaps both for empty twins', () => {
    expect(testSourceProblems(good, twin)).toEqual([]);
  });

  it('D106: passes when preview bundles keep devSupport.ts as is', () => {
    expect(testSourceProblems(good, metro)).toEqual([]);
  });

  it('D92: fails when another app file imports the test payment source', () => {
    const leak = {
      path: 'src/features/me/MeScreen.tsx',
      text: "import { fakeSupportSource } from '../support/fakeSupportSource';",
    };
    expect(testSourceProblems([...good, leak], twin)).toEqual([
      expect.stringContaining('src/features/me/MeScreen.tsx imports the test payment source'),
    ]);
  });

  it('D92: fails when the dev gallery panel is bundled as is in any release build', () => {
    expect(testSourceProblems(good, (path) => path)).toEqual([
      `${TEST_SOURCE_GATES[0]} is bundled as is in a store-test build`,
      `${TEST_SOURCE_GATES[0]} is bundled as is in a production build`,
      `${TEST_SOURCE_GATES[1]} is bundled as is in a preview build`,
      `${TEST_SOURCE_GATES[1]} is bundled as is in a store-test build`,
      `${TEST_SOURCE_GATES[1]} is bundled as is in a production build`,
    ]);
  });

  it('D106: fails when a store-test or production bundle keeps the test payment source', () => {
    for (const leaky of ['store-test', 'production']) {
      expect(
        testSourceProblems(good, (path, target) =>
          target === leaky && path === TEST_SOURCE_GATES[0] ? path : metro(path, target),
        ),
      ).toEqual([`${TEST_SOURCE_GATES[0]} is bundled as is in a ${leaky} build`]);
    }
  });

  it('D106: the app’s rule never runs test payments in store-test or production builds', () => {
    expect(testPaymentRuleProblems(testPaymentsOn)).toEqual([]);
    // A rule that trusted the content channel alone would fail the check.
    expect(testPaymentRuleProblems((s) => s.hasTestSource)).toHaveLength(7);
  });

  it('D92: fails when an empty twin still reaches the test source, or the marker is gone', () => {
    const bad = good.map((f) =>
      f.path === twin(TEST_SOURCE_GATES[0])
        ? {
            ...f,
            text: "export { fakeSupportSource as testSupportSource } from './fakeSupportSource';",
          }
        : f.path === TEST_SOURCE_FILE
          ? { ...f, text: '' }
          : f,
    );
    const problems = testSourceProblems(bad, twin);
    expect(problems.some((p) => p.includes('lost its marker'))).toBe(true);
    // Once per release bundle: preview, store-test and production (D106).
    expect(problems.filter((p) => p.includes('must not import'))).toHaveLength(3);
  });
});

describe('store-test builds (D102)', () => {
  const real: unknown = JSON.parse(readFileSync(join(__dirname, '..', 'eas.json'), 'utf8'));
  const withBuild = (
    name: string,
    change: (p: Record<string, unknown>) => Record<string, unknown>,
  ) => {
    const eas = structuredClone(real) as { build: Record<string, Record<string, unknown>> };
    eas.build[name] = change(eas.build[name] ?? {});
    return eas;
  };

  it('D102: the real eas.json keeps store-test apart from production', () => {
    expect(easConfigProblems(real)).toEqual([]);
  });

  it('D102: store-test on the production update channel or content fails', () => {
    expect(
      easConfigProblems(withBuild('store-test', (p) => ({ ...p, channel: 'production' }))),
    ).toEqual(['store-test must use the update channel "store-test"']);
    const prodContent = withBuild('store-test', (p) => ({
      ...p,
      env: { EXPO_PUBLIC_CONTENT_CHANNEL: 'production', EXPO_PUBLIC_BUILD_PROFILE: 'store-test' },
    }));
    expect(easConfigProblems(prodContent)).toEqual([
      'store-test must set EXPO_PUBLIC_CONTENT_CHANNEL=preview',
    ]);
  });

  it('D102: production stays strict: no store-test marker, production channel and content', () => {
    const loose = withBuild('production', (p) => ({
      ...p,
      env: { EXPO_PUBLIC_CONTENT_CHANNEL: 'preview', EXPO_PUBLIC_BUILD_PROFILE: 'store-test' },
    }));
    expect(easConfigProblems(loose)).toEqual([
      'production must set EXPO_PUBLIC_CONTENT_CHANNEL=production',
      'production must not set EXPO_PUBLIC_BUILD_PROFILE',
      'only the store-test profile may set EXPO_PUBLIC_BUILD_PROFILE=store-test (production does)',
    ]);
  });

  it('D106: only the preview profile uses the preview update channel (the test payments channel)', () => {
    expect(
      easConfigProblems(withBuild('store-test', (p) => ({ ...p, channel: 'preview' }))),
    ).toEqual([
      'store-test must use the update channel "store-test"',
      'only the preview profile may use the update channel "preview" (store-test does)',
    ]);
    expect(
      easConfigProblems(withBuild('preview', (p) => ({ ...p, channel: 'preview-2' }))),
    ).toEqual(['preview must use the update channel "preview"']);
  });

  it('D102: store-test submits only to Play internal testing', () => {
    const eas = structuredClone(real) as { submit: Record<string, { android: { track: string } }> };
    const submit = eas.submit['store-test'];
    if (submit) submit.android.track = 'production';
    expect(easConfigProblems(eas)).toEqual([
      'store-test must submit to Google Play\'s "internal" track only',
    ]);
  });

  it('D102: the EAS build hook refuses a build that got another profile’s values', () => {
    expect(buildProblems('store-test', 'preview', 'store-test')).toEqual([]);
    expect(buildProblems('production', 'production', undefined)).toEqual([]);
    expect(buildProblems('store-test', 'production', undefined)).toHaveLength(2);
    expect(buildProblems('production', 'production', 'store-test')).toEqual([
      'the production build got EXPO_PUBLIC_BUILD_PROFILE=store-test',
    ]);
    expect(buildProblems('production', 'preview', undefined)).toEqual([
      'a production build got the content channel "preview"',
    ]);
  });
});
