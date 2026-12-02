import { expect, it } from 'vitest';
import { readAllRows } from './pagination';

it('reads beyond API caps, including caps smaller than the requested page', async () => {
  const all = Array.from({length: 1205}, (_, id) => ({id}));
  const result = await readAllRows(async (from, to) => ({data: all.slice(from, Math.min(to + 1, from + 100)), error: null}));
  expect(result).toEqual(all);
});
it('rejects incomplete results when a later page fails', async () => {
  await expect(readAllRows(async from => from === 0
    ? {data: [{id: 1}], error: null}
    : {data: null, error: {message: 'connection lost'}})).rejects.toThrow('connection lost');
});
