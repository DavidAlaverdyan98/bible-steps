import { parseEnv } from '../src/config/parseEnv';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { filesForChannel } from '../src/content/devOnly';
import { checkPeople, lessonPlaces, PEOPLE_PATH } from '../src/content/people';
import { formatIssue, validateContent } from '../src/content/rules';
import { BUNDLE_PATH, jsonPaths, parseJsonText, readJsonFiles, ROOT } from './content-files';
import { bundlesTestCourse } from './metro-dev-content';
import { testCourseLeaks } from './test-course';

// npm run validate:content — checks content/ against docs/content-format.md. Exit 1 on errors.

const env = parseEnv({ EXPO_PUBLIC_CONTENT_CHANNEL: process.env.EXPO_PUBLIC_CONTENT_CHANNEL });
if (!env.ok) {
  process.stderr.write(`${env.error}\n`);
  process.exit(1);
}
const channel = env.value.env.contentChannel;

// D69: the channel's own view of content/ (the test course only on development), then a check
// that nothing would bundle it anywhere else.
const read = readJsonFiles(jsonPaths('content/courses'));
const content = { ...read, files: filesForChannel(read.files, channel) };
const locales = readJsonFiles(jsonPaths('src/i18n/locales'));
const issues = validateContent({ files: content.files, locales: locales.files, channel });

// D98, D99: People of the Bible: each person lists exactly their level's pp- lessons, in every app
// language (hy, en and ru; any status: the app hides unapproved ones in production, R23).
const peopleData = parseJsonText(readFileSync(join(ROOT, PEOPLE_PATH), 'utf8'));
const people = checkPeople(peopleData, lessonPlaces(read.files));

const errors = [
  ...content.errors,
  ...people,
  ...testCourseLeaks(channel, readFileSync(join(ROOT, BUNDLE_PATH), 'utf8'), bundlesTestCourse),
  ...locales.errors,
  ...issues.filter((i) => i.level === 'error').map(formatIssue),
];
const warnings = [...issues.filter((i) => i.level === 'warning').map(formatIssue)];

for (const line of warnings) process.stdout.write(`${line}\n`);
for (const line of errors) process.stderr.write(`${line}\n`);
process.stdout.write(
  `Content (${channel}): ${content.files.length} files, ${errors.length} errors, ${warnings.length} warnings\n`,
);
process.exit(errors.length > 0 ? 1 : 0);
