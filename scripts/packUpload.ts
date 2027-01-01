import {
  ManifestSchema,
  PackSchema,
  PACK_BUCKET,
  PRIVATE_PACK_BUCKET,
  PrivateManifestSchema,
  PrivatePackSchema,
} from '../src/content/packFormat';
import { sha256Hex, type BuiltPacks, type PackFile, type PackSet } from './packs';

type Destination = typeof PACK_BUCKET | typeof PRIVATE_PACK_BUCKET;

type Publisher = {
  isPrivate: (bucket: Destination) => Promise<boolean>;
  publishCatalog: () => void;
  upload: (bucket: Destination, file: PackFile, manifest: boolean) => Promise<void>;
};

/** Check the serialized bytes at the upload boundary, independent of the builder. */
function checkSet(set: PackSet, paid: boolean): void {
  const manifest = (paid ? PrivateManifestSchema : ManifestSchema).parse(
    JSON.parse(set.manifest.text),
  );
  if (
    set.manifest.path !== (paid ? 'private/manifest.json' : 'packs/manifest.json') ||
    manifest.packs.length !== set.files.length
  )
    throw new Error('Invalid pack manifest.');
  for (const [i, file] of set.files.entries()) {
    const entry = manifest.packs[i];
    if (entry?.path !== file.path)
      throw new Error('Pack destinations are mixed. Nothing published.');
    const pack = (paid ? PrivatePackSchema : PackSchema).parse(JSON.parse(file.text));
    if (
      entry.sha256 !== sha256Hex(file.text) ||
      entry.course !== pack.course ||
      entry.level !== pack.level ||
      entry.lang !== pack.lang ||
      entry.lessons !== pack.lessons.length
    ) {
      throw new Error('Pack does not match manifest.');
    }
  }
}

/** D108: never send a paid file to public storage, even if private storage is unavailable. */
export async function publishPacks(built: BuiltPacks, publisher: Publisher): Promise<void> {
  const { premium } = built;
  checkSet(built, false);
  checkSet(premium, true);
  if (!(await publisher.isPrivate(PRIVATE_PACK_BUCKET))) {
    throw new Error(`Create or fix the private bucket "${PRIVATE_PACK_BUCKET}" before publishing.`);
  }
  publisher.publishCatalog();
  for (const f of premium.files) await publisher.upload(PRIVATE_PACK_BUCKET, f, false);
  for (const f of built.files) await publisher.upload(PACK_BUCKET, f, false);
  await publisher.upload(PRIVATE_PACK_BUCKET, premium.manifest, true);
  await publisher.upload(PACK_BUCKET, built.manifest, true);
}
