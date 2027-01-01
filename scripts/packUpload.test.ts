import { fakeCourse, fakeLesson } from '../src/content/fixtures';
import { CourseSchema, LessonSchema } from '../src/content/schema';
import { buildPacks } from './packs';
import { publishPacks } from './packUpload';

const course = CourseSchema.parse(fakeCourse({ id: 'bible-people', code: 'pp' }));
const packs = buildPacks(
  [1, 2].map((position) =>
    LessonSchema.parse(
      fakeLesson({
        id: `pp-2-0${position}`,
        course: course.id,
        level: 2,
        position,
      }),
    ),
  ),
  [{ ...course, levels: course.levels.map((level) => ({ ...level, level: 2 })) }],
  'dev',
);

it('D108: a paid body under a free filename fails before publication', async () => {
  const upload = jest.fn();
  const files = packs.files.map((f) => ({ ...f, text: packs.premium.files[0]!.text }));
  await expect(
    publishPacks(
      { ...packs, files },
      {
        isPrivate: async () => true,
        publishCatalog: jest.fn(),
        upload,
      },
    ),
  ).rejects.toThrow();
  expect(upload).not.toHaveBeenCalled();
});

it('D108: refuse a private file accidentally queued for public upload', async () => {
  const upload = jest.fn();
  await expect(
    publishPacks(
      { ...packs, files: packs.premium.files },
      {
        isPrivate: async () => true,
        publishCatalog: jest.fn(),
        upload,
      },
    ),
  ).rejects.toThrow('destinations');
  expect(upload).not.toHaveBeenCalled();
});

it('D108: a missing or public premium bucket stops publication before any writes', async () => {
  const publishCatalog = jest.fn();
  const upload = jest.fn();
  await expect(
    publishPacks(packs, { isPrivate: async () => false, publishCatalog, upload }),
  ).rejects.toThrow('heroes-premium');
  expect(publishCatalog).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
});

it('D108: two destinations, all files before either manifest, public manifest last', async () => {
  const calls: string[] = [];
  await publishPacks(packs, {
    isPrivate: async (bucket) => bucket === 'heroes-premium',
    publishCatalog: () => calls.push('catalog'),
    upload: async (bucket, f) => {
      calls.push(bucket + '/' + f.path);
    },
  });
  expect(calls).toEqual([
    'catalog',
    'heroes-premium/' + packs.premium.files[0]!.path,
    'content/' + packs.files[0]!.path,
    'heroes-premium/private/manifest.json',
    'content/packs/manifest.json',
  ]);
});

it('D108: no fallback to the public bucket when a private upload fails', async () => {
  const upload = jest.fn().mockRejectedValue(new Error('offline'));
  await expect(
    publishPacks(packs, { isPrivate: async () => true, publishCatalog: jest.fn(), upload }),
  ).rejects.toThrow('offline');
  expect(upload).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledWith('heroes-premium', packs.premium.files[0], false);
});
