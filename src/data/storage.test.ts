import { memoryKeyValue } from './keyValue';
import { jsonStorage } from './storage';

describe('jsonStorage', () => {
  it('D31: writes JSON and reads it back', async () => {
    const kv = memoryKeyValue();
    const storage = jsonStorage<{ n: number }>(kv);
    await storage.setItem('k', { state: { n: 1 }, version: 1 });
    expect(kv.snapshot()).toEqual({ k: '{"state":{"n":1},"version":1}' });
    expect(await storage.getItem('k')).toEqual({ state: { n: 1 }, version: 1 });
    await storage.removeItem('k');
    expect(await storage.getItem('k')).toBeNull();
  });

  it('D43: a damaged value reads as nothing saved', async () => {
    const storage = jsonStorage(memoryKeyValue({ k: '{"state":{"n":' }));
    expect(await storage.getItem('k')).toBeNull();
  });

  it('D43: a failing store neither crashes a read nor a write', async () => {
    const broken = {
      getItem: () => Promise.reject(new Error('disk')),
      setItem: () => Promise.reject(new Error('disk')),
      removeItem: () => Promise.resolve(),
    };
    const storage = jsonStorage(broken);
    expect(await storage.getItem('k')).toBeNull();
    await expect(storage.setItem('k', { state: {}, version: 1 })).resolves.toBeUndefined();
  });
});
