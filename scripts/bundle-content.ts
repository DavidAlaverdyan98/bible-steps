import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  APPROVED_BUNDLE_PATH,
  approvedOnDisk,
  BUNDLE_PATH,
  DEV_BUNDLE_PATH,
  jsonPaths,
  renderBundle,
  ROOT,
} from './content-files';

// npm run bundle:content — regenerate the bundled level-1 index after adding or moving lessons.
const paths = jsonPaths('content/courses');
writeFileSync(join(ROOT, BUNDLE_PATH), renderBundle(paths));
writeFileSync(join(ROOT, DEV_BUNDLE_PATH), renderBundle(paths, 'test-course'));
writeFileSync(join(ROOT, APPROVED_BUNDLE_PATH), renderBundle(paths, 'approved', approvedOnDisk));
process.stdout.write(`Wrote ${BUNDLE_PATH}, ${APPROVED_BUNDLE_PATH} and ${DEV_BUNDLE_PATH}\n`);
