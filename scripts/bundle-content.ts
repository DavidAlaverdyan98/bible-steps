import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { BUNDLE_PATH, jsonPaths, renderBundle, ROOT } from './content-files';

// npm run bundle:content — regenerate the bundled level-1 index after adding or moving lessons.
writeFileSync(join(ROOT, BUNDLE_PATH), renderBundle(jsonPaths('content/courses')));
process.stdout.write(`Wrote ${BUNDLE_PATH}\n`);
