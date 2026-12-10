import type { ContentChannel } from '../src/config/parseEnv';
import { showsTestCourse, TEST_COURSE_DIR } from '../src/content/devOnly';

/**
 * D69: every way the test course could reach a channel other than development. `appBundle` is the
 * source of src/content/generated/bundled.ts; `metroBundles` is metro.config.js's decision.
 */
export function testCourseLeaks(
  channel: ContentChannel,
  appBundle: string,
  metroBundles: (channel: ContentChannel) => boolean,
): string[] {
  const leaks: string[] = [];
  if (appBundle.includes(TEST_COURSE_DIR)) {
    leaks.push(
      'src/content/generated/bundled.ts: imports the test course (run npm run bundle:content) (D69)',
    );
  }
  if (!showsTestCourse(channel) && metroBundles(channel)) {
    leaks.push(`metro.config.js: would bundle the test course on the ${channel} channel (D69)`);
  }
  return leaks;
}
