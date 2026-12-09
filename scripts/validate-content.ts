import { parseEnv } from '../src/config/parseEnv';
import { formatIssue, validateContent } from '../src/content/rules';
import { jsonPaths, readJsonFiles } from './content-files';

// npm run validate:content — checks content/ against docs/content-format.md. Exit 1 on errors.

const env = parseEnv({ EXPO_PUBLIC_CONTENT_CHANNEL: process.env.EXPO_PUBLIC_CONTENT_CHANNEL });
if (!env.ok) {
  process.stderr.write(`${env.error}\n`);
  process.exit(1);
}
const channel = env.value.env.contentChannel;

const content = readJsonFiles(jsonPaths('content/courses'));
const locales = readJsonFiles(jsonPaths('src/i18n/locales'));
const issues = validateContent({ files: content.files, locales: locales.files, channel });

const errors = [
  ...content.errors,
  ...locales.errors,
  ...issues.filter((i) => i.level === 'error').map(formatIssue),
];
const warnings = issues.filter((i) => i.level === 'warning').map(formatIssue);

for (const line of warnings) process.stdout.write(`${line}\n`);
for (const line of errors) process.stderr.write(`${line}\n`);
process.stdout.write(
  `Content (${channel}): ${content.files.length} files, ${errors.length} errors, ${warnings.length} warnings\n`,
);
process.exit(errors.length > 0 ? 1 : 0);
