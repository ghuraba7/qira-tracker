import test from 'node:test';
import assert from 'node:assert/strict';
import { syncOnce } from '../../js/sync/engine.js';

test('edits made offline on two devices never overwrite each other', async () => {
  let value = { revision: 0, value: null };
  const cloud = async (op, input) => {
    if (op === 'qira_pull') return value;
    if (value.revision !== input.expected_revision) return { ok: false };
    value = { revision: value.revision + 1, value: input.next_value };
    return { ok: true, revision: value.revision };
  };
  const device = name => {
    let local = { dirty: true, revision: 0, value: { name } };
    return { readLocal: async () => local, adopt: async remote => {
      local = { ...local, revision: remote.revision, dirty: false };
    }, cloud };
  };
  const a = device('A');
  const b = device('B');
  assert.equal(await syncOnce(a), 'segerak');
  assert.equal(await syncOnce(b), 'konflik');
  assert.equal(value.value.name, 'A');
  assert.deepEqual(await b.readLocal(), { dirty: true, revision: 0, value: { name: 'B' } });
});

test('lost response can be retried without writing again', async () => {
  let wrote = 0;
  let adopted;
  const result = await syncOnce({
    readLocal: async () => ({ dirty: true, revision: 1, value: { z: 2, a: 1 } }),
    cloud: async op => {
      if (op === 'qira_pull') return { revision: 2, value: { a: 1, z: 2 } };
      wrote++;
    },
    adopt: async (remote, local, download) => { adopted = [remote.revision, download]; },
  });
  assert.deepEqual([result, wrote, adopted], ['segerak', 0, [2, false]]);
});

test('separate changes from a common revision merge without deleting records', async () => {
  const base = { students: [{ id: 'one', name: 'Asal' }], ledger: [] };
  const local = { revision: 1, dirty: true, base, value: { ...base, students: [{ id: 'one', name: 'Baharu' }] } };
  const remote = { revision: 2, value: { ...base, ledger: [{ id: 'payment' }] } };
  const result = await syncOnce({
    readLocal: async () => local,
    cloud: async (op, input) => {
      if (op === 'qira_pull') return remote;
      assert.equal(input.expected_revision, 2);
      assert.deepEqual(input.next_value, { students: [{ id: 'one', name: 'Baharu' }], ledger: [{ id: 'payment' }] });
      return { ok: true, revision: 3 };
    },
    adopt: async (next, prior, download) => assert.deepEqual([next.revision, prior, download], [3, local, true]),
  });
  assert.equal(result, 'segerak');
});

test('cloud updates reach a clean device and dirty writes survive network errors', async () => {
  const remote = { revision: 3, value: { students: [] } };
  let adopted;
  const cloud = async () => remote;
  const adopt = async (...args) => { adopted = args; };
  const local = { dirty: false, revision: 2 };
  assert.equal(await syncOnce({ readLocal: async () => local, cloud, adopt }), 'segerak');
  assert.deepEqual(adopted, [remote, local, true]);
  adopted = null;
  await assert.rejects(syncOnce({ readLocal: async () => ({ ...local, dirty: true }), cloud: async () => { throw new Error('offline'); }, adopt }), /offline/);
  assert.equal(adopted, null);
});
