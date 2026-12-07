import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readNotebook } from '../extension/page-actions.js';
import { deferred, panel, video } from './panel-fixture.js';

const oldVideo = video(1, 'Old account video');

async function linkedDrafts() {
  const f = await panel({ sourceCount: 2 });
  f.script = call => {
    const result = f.defaultResult(call);
    if (call.operation === 'list') Object.assign(result.sources[0], oldVideo, { kind: '유튜브' });
    return result;
  };
  await f.click('load-sources');
  await f.click('extract-sources');
  await f.click('open-ai-copy');
  await f.change('analysis-notes', 'OLD NOTES', 'input');
  await f.click('purpose-page');
  await f.change('reviewed-report', 'OLD ARTICLE', 'input');
  return f;
}

for (const [operation, button] of [['text', 'extract-sources'], ['list', 'load-sources']]) {
  test(`confirmed ${operation} mismatch permanently drops both drafts and AI evidence but keeps Markdown`, async () => {
    const f = await linkedDrafts(), tab = f.tabs[0], next = f.script;
    const lateText = deferred();
    const window = { WIZ_global_data: { SNlM0e: 'TEST_TOKEN_ONLY', QrtxK: operation === 'text' ? '1' : '0' } };
    tab.account = window.WIZ_global_data.QrtxK;
    f.script = call => {
      if (call.operation !== operation) return next(call);
      if (operation === 'text' && call.sourceId === 's1') return lateText.promise;
      const run = vm.runInNewContext(`(${readNotebook})`, {
        location: new URL(tab.url), URLSearchParams, window, AbortController, setTimeout, clearTimeout,
        document: { documentElement: { lang: 'ko' } },
        fetch: async () => {
          // The list adapter initially knows the URL only. Its in-flight account changes at the RPC boundary.
          tab.account = window.WIZ_global_data.QrtxK = '1';
          return { ok: true };
        },
      });
      return run(call);
    };

    await f.click(button);
    lateText.resolve({ text: 'Late pre-switch text' });
    await f.flush();
    assert.equal(f.get('analysis-notes').value, '');
    assert.equal(f.get('reviewed-report').value, '');
    assert.equal(f.get('reviewed-report').disabled, true);
    await f.click('copy-markdown');
    assert.match(f.clipboard, /Text s0/);
    assert.match(f.clipboard, /Text s1/);
    assert.doesNotMatch(f.clipboard, /Late pre-switch text/);

    tab.account = '0';
    await f.click('open-ai-copy');
    const writes = [];
    f.clipboardHook = () => writes.push(f.clipboard);
    await f.click('copy-page');
    await f.click('purpose-report');
    await f.click('copy-report');
    assert.equal(writes.length, 0);
    await f.click('purpose-page');
    await f.change('reviewed-report', 'NEW ARTICLE', 'input');
    await f.click('copy-page');
    assert.equal(writes.length, 1);
    assert.match(f.clipboard, /NEW ARTICLE/);
    assert.ok(!f.clipboard.includes(oldVideo.url));
    assert.doesNotMatch(f.clipboard, /OLD ARTICLE|OLD NOTES|Old account video|Text s0/);
  });
}

test('ordinary notebook read failures leave both drafts and copy evidence usable', async () => {
  const f = await linkedDrafts(), next = f.script;
  f.queryHook = () => { throw new Error('Tab lookup unavailable'); };
  await f.click('extract-sources');
  f.queryHook = null;
  f.script = call => call.operation === 'list' ? { error: 'Offline' } : next(call);
  await f.click('load-sources');
  await f.click('copy-page');
  assert.match(f.clipboard, /OLD ARTICLE/);
  assert.ok(f.clipboard.includes(oldVideo.url));
  await f.click('purpose-report');
  await f.click('copy-report');
  assert.match(f.clipboard, /OLD NOTES/);
  assert.match(f.clipboard, /Text s0/);
});

test('a delayed mismatch reading legacy sources cannot discard drafts for another account', async () => {
  const f = await linkedDrafts(), next = f.script;
  f.tabs[0].account = '1';
  await f.click('open-ai-copy');
  await f.change('analysis-notes', 'NEW NOTES', 'input');
  await f.change('reviewed-report', 'NEW ACCOUNT ARTICLE', 'input');
  const lateMismatch = deferred();
  f.script = call => call.operation === 'text' && call.context.authuser === '0' ? lateMismatch.promise : next(call);
  await f.click('extract-sources');
  assert.equal(f.get('activity').hidden, false);
  lateMismatch.resolve({ code: 'CONTEXT_CHANGED', error: 'Notebook or account changed' });
  await f.flush();

  assert.equal(f.get('analysis-notes').value, 'NEW NOTES');
  await f.click('copy-page');
  assert.match(f.clipboard, /NEW ACCOUNT ARTICLE/);
  assert.ok(!f.clipboard.includes(oldVideo.url));
});
