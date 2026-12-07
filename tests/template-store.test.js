import test from 'node:test';
import assert from 'node:assert/strict';
import { connectTemplate } from '../extension/template-store.js';

function fixture() {
  const stored = { videoLibrary: { revision: 5 } };
  const writes = [];
  const listeners = new Set();
  let readGate, writeError, readError;
  const emit = (changes, area = 'local') => listeners.forEach(fn => fn(changes, area));
  const api = { storage: {
    local: {
      async get(key) {
        if (readError) throw readError;
        const value = structuredClone(stored[key]);
        const gate = readGate;
        readGate = undefined;
        if (gate) await gate;
        return value === undefined ? {} : { [key]: value };
      },
      async set(values) {
        writes.push(structuredClone(values));
        if (writeError) throw writeError;
        const changes = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { oldValue: stored[key], newValue: value }]));
        Object.assign(stored, structuredClone(values));
        emit(changes);
      },
      async remove(key) {
        if (writeError) throw writeError;
        const oldValue = stored[key];
        delete stored[key];
        if (oldValue !== undefined) emit({ [key]: { oldValue } });
      },
    },
    onChanged: {
      addListener: fn => listeners.add(fn),
      removeListener: fn => listeners.delete(fn),
    },
  } };
  return {
    open(t) {
      const seen = [];
      const client = connectTemplate(api, value => seen.push(value));
      t.after(client.dispose);
      return { client, seen };
    },
    pauseRead() {
      let release;
      readGate = new Promise(resolve => { release = resolve; });
      return release;
    },
    failWrites(error) { writeError = error; },
    failReads(error) { readError = error; },
    snapshot: () => structuredClone(stored),
    writes,
    emit,
  };
}

test('panels share explicit template saves, replacement and deletion across reopening', async t => {
  const f = fixture();
  const a = f.open(t), b = f.open(t);
  await Promise.all([a.client.ready, b.client.ready]);
  assert.deepEqual(a.seen, [null]);
  assert.deepEqual(f.writes, []);

  const editor = { template: '  첫 줄\n둘째 줄  ', analysisDraft: '비공개 초안' };
  await a.client.save(editor.template);
  await b.client.save('교체한 양식');
  const expected = [null, editor.template, '교체한 양식'];
  assert.deepEqual(a.seen, expected);
  assert.deepEqual(b.seen, expected);
  assert.deepEqual(f.writes, [{ customTemplate: editor.template }, { customTemplate: '교체한 양식' }]);

  a.client.dispose();
  const reopened = f.open(t);
  await reopened.client.ready;
  assert.deepEqual(reopened.seen, ['교체한 양식']);
  await reopened.client.remove();

  const afterDelete = f.open(t);
  await afterDelete.client.ready;
  assert.deepEqual(a.seen, expected);
  assert.deepEqual(b.seen, [...expected, null]);
  assert.deepEqual(reopened.seen, ['교체한 양식', null]);
  assert.deepEqual(afterDelete.seen, [null]);
  assert.deepEqual(f.snapshot(), { videoLibrary: { revision: 5 } });
});

test('blank and failed mutations keep the last committed template for both panels', async t => {
  const f = fixture();
  const a = f.open(t), b = f.open(t);
  await Promise.all([a.client.ready, b.client.ready]);
  await a.client.save('보관된 양식');

  await assert.rejects(b.client.save(' \n\t '), TypeError);
  assert.deepEqual(f.writes, [{ customTemplate: '보관된 양식' }]);
  const error = new Error('Disk full');
  f.failWrites(error);
  await assert.rejects(a.client.save('저장 실패'), error);
  await assert.rejects(b.client.remove(), error);
  assert.deepEqual(a.seen, [null, '보관된 양식']);
  assert.deepEqual(b.seen, a.seen);
  assert.deepEqual(f.snapshot(), { videoLibrary: { revision: 5 }, customTemplate: '보관된 양식' });

  f.failWrites(undefined);
  await b.client.save('재시도 성공');
  assert.deepEqual(a.seen, [null, '보관된 양식', '재시도 성공']);
  assert.deepEqual(b.seen, a.seen);
});

test('a delayed starting read cannot overwrite a newer local save or deletion', async t => {
  const f = fixture();
  const a = f.open(t);
  await a.client.ready;
  await a.client.save('이전 양식');

  for (const [change, expected] of [
    [() => a.client.save('새 양식'), '새 양식'],
    [() => a.client.remove(), null],
  ]) {
    const release = f.pauseRead();
    const b = f.open(t);
    await change();
    release();
    await b.client.ready;
    assert.deepEqual(b.seen, [expected]);
    b.client.dispose();
  }
});

test('unrelated keys and nonlocal events do not change the template', async t => {
  const f = fixture();
  const { client, seen } = f.open(t);
  await client.ready;
  f.emit({ videoLibrary: { newValue: { revision: 6 } } });
  f.emit({ customTemplate: { newValue: '동기화 양식' } }, 'sync');
  assert.deepEqual(seen, [null]);
});

test('an unavailable initial read rejects independently of future committed events', async t => {
  const f = fixture();
  const error = new Error('Storage unavailable');
  f.failReads(error);
  const a = f.open(t);
  await assert.rejects(a.client.ready, error);
  assert.deepEqual(a.seen, []);

  f.failReads(undefined);
  const b = f.open(t);
  await b.client.ready;
  await b.client.save('복구 후 양식');
  assert.deepEqual(a.seen, ['복구 후 양식']);
});
