import test from 'node:test';
import assert from 'node:assert/strict';
import { panel, backend, deferred, video, notebookUrl } from './panel-fixture.js';

test('read-only local preview starts with an installation notice and disabled actions', async () => {
  const f = await panel({ readonly: true });
  assert.match(f.get('context-label').textContent, /설치/); assert.equal(f.get('collect-videos').disabled, true);
  assert.equal(f.get('add-urls').disabled, true); assert.equal(f.get('notice').className, 'notice');
});

test('two rendered panels share search-scoped selection, delete, undo and checkbox focus', async () => {
  const shared = backend({ videos: [video(1, 'Alpha'), video(2, 'Beta')] });
  const a = await panel({ shared }), b = await panel({ shared });
  await a.change('video-search', 'Alpha', 'input');
  const checkbox = a.get('video-list').children[0].children[0]; checkbox.focus();
  await a.change(checkbox, false);
  assert.equal(a.document.activeElement.dataset.focusKey, `video:${video(1).url}`);
  assert.equal(b.get('video-list').children[0].children[0].checked, false);
  assert.match(a.get('delete-videos').textContent, /선택 1개 삭제 \(검색 밖 1개 포함\)/);
  await a.click('delete-videos');
  await shared.handler({ type: 'add', items: [video(3, 'Gamma')] });
  await a.click('undo-delete');
  assert.equal(b.get('video-count').textContent, '3'); assert.equal(b.get('video-list').children[0].children[0].checked, false);
  await a.change('select-videos', true);
  assert.equal(b.get('video-selected').textContent, '3');
  await a.change('select-videos', false);
  assert.equal(b.get('video-selected').textContent, '2');
});

test('fresh re-extraction replaces successful text, preserves failed text and retries only failures', async () => {
  const f = await panel(); await f.click('load-sources'); await f.click('extract-sources');
  assert.equal(f.get('retry-sources').disabled, true); assert.equal(f.get('extract-sources').disabled, false);
  f.script = call => call.operation === 'text' ? call.sourceId === 's0' ? { error: 'Refresh failed' } : { text: 'New text s1' } : f.defaultResult(call);
  await f.click('extract-sources'); await f.click('copy-markdown');
  assert.match(f.clipboard, /Text s0/); assert.match(f.clipboard, /New text s1/); assert.match(f.clipboard, /이전에 추출한 본문/); assert.match(f.clipboard, /Refresh failed/);
  const before = f.calls.length; f.script = call => ({ text: `Retried ${call.sourceId}` }); await f.click('retry-sources');
  assert.deepEqual(f.calls.slice(before).map(call => call.sourceId), ['s0']);
  await f.click('copy-markdown'); assert.match(f.clipboard, /Retried s0/); assert.doesNotMatch(f.clipboard, /이전에 추출한 본문/);
});

test('omission-only notebooks show every row and can export a report', async () => {
  const f = await panel({ sourceCount: 0, omissions: [{ rowIndex: 0, title: 'Unknown', reason: 'ID 없음' }, { rowIndex: 1, title: 'Duplicate', reason: '중복 ID' }] });
  await f.click('load-sources');
  assert.equal(f.get('source-count').textContent, '2'); assert.equal(f.get('source-omissions').children.length, 2);
  assert.equal(f.get('download-markdown').disabled, false); assert.equal(f.get('extract-sources').disabled, true);
  await f.click('copy-markdown'); assert.match(f.clipboard, /Unknown: ID 없음/); assert.match(f.clipboard, /Duplicate: 중복 ID/);
});

test('first 429 stops the shared queue at three requests and cooldown requires manual retry', async () => {
  const f = await panel({ sourceCount: 6 }); await f.click('load-sources');
  const requests = []; f.script = call => { const wait = deferred(); requests.push({ call, ...wait }); return wait.promise; };
  await f.click('extract-sources'); assert.equal(requests.length, 3);
  requests[0].resolve({ error: 'Too many', code: 'RATE_LIMITED', retryAt: Date.now() + 30000 }); await f.flush();
  assert.equal(requests.length, 3); assert.equal(f.get('retry-sources').disabled, true);
  requests[1].resolve({ text: 'First sibling' }); requests[2].resolve({ text: 'Second sibling' }); await f.flush();
  assert.equal(requests.length, 3); assert.equal(f.get('activity').hidden, true); assert.equal(f.get('cooldown').hidden, false);
  assert.equal(f.get('load-sources').disabled, true);
  await f.advance(31000); assert.equal(requests.length, 3); assert.equal(f.get('retry-sources').disabled, false);
  f.script = call => ({ text: `Retried ${call.sourceId}` }); const before = f.calls.length; await f.click('retry-sources');
  assert.deepEqual(f.calls.slice(before).map(call => call.sourceId).sort(), ['s0', 's3', 's4', 's5']);
});

test('cancel drains in-flight requests before allowing another job and keeps earlier text', async () => {
  const f = await panel({ sourceCount: 5 }); await f.click('load-sources'); await f.click('extract-sources');
  const requests = []; f.script = () => { const wait = deferred(); requests.push(wait); return wait.promise; };
  await f.click('extract-sources'); assert.equal(requests.length, 3); await f.click('stop-job');
  assert.equal(f.get('extract-sources').disabled, true); assert.equal(f.get('activity').hidden, false);
  f.get('extract-sources').fire('click'); await f.flush(); assert.equal(requests.length, 3);
  requests.forEach(wait => wait.resolve({ text: 'Must not replace on cancellation' })); await f.flush();
  assert.equal(f.get('activity').hidden, true); assert.equal(f.get('retry-sources').disabled, false);
  await f.click('copy-markdown'); assert.match(f.clipboard, /Text s0/); assert.match(f.clipboard, /최근 갱신이 중단/); assert.doesNotMatch(f.clipboard, /Must not replace/);
});

test('duplicate job starts are rejected before context lookup completes', async () => {
  const f = await panel(); const gate = deferred(); f.queryHook = () => gate.promise;
  f.get('load-sources').fire('click'); f.get('load-sources').fire('click'); await f.flush();
  assert.equal(f.calls.length, 0); gate.resolve(); await f.flush();
  assert.equal(f.calls.filter(call => call.operation === 'list').length, 1);
});

test('choosing another notebook or a failed load retains the old export and never follows active tabs', async () => {
  const otherUrl = notebookUrl.replace('789abc', '789def');
  const f = await panel({ tabs: [{ id: 20, active: true, url: notebookUrl, title: 'Same title' }, { id: 21, active: false, url: otherUrl + '?authuser=1', title: 'Same title' }, { id: 22, active: false, url: otherUrl, title: 'Other window', windowId: 2 }] });
  await f.click('load-sources'); await f.click('extract-sources');
  assert.equal(f.get('notebook-target').children.length, 3);
  assert.notEqual(f.get('notebook-target').children[1].textContent, f.get('notebook-target').children[2].textContent);
  await f.change('notebook-target', '21'); assert.equal(f.get('extract-sources').disabled, true); assert.equal(f.get('copy-markdown').disabled, false);
  f.script = () => ({ error: 'Cannot load other notebook' }); await f.click('load-sources'); await f.click('copy-markdown'); assert.match(f.clipboard, /Text s0/);
  f.tabs.forEach(tab => { tab.active = tab.id === 20; }); await f.refresh(); assert.equal(f.get('notebook-target').value, '21');
  f.tabs = f.tabs.filter(tab => tab.id !== 21); await f.refresh(); assert.equal(f.get('notebook-target').value, '21'); assert.equal(f.get('load-sources').disabled, true);
});

test('a changed tab discards list and collection batches before they are saved', async () => {
  const f = await panel();
  f.script = call => { const result = f.defaultResult(call); f.tabs[0].url += '?authuser=2'; return result; };
  await f.click('load-sources'); assert.equal(f.get('source-count').textContent, '0'); assert.match(f.get('notice').textContent, /바뀌었/);
  const y = await panel({ tabs: [{ id: 10, active: true, url: 'https://www.youtube.com/results?search_query=one' }] });
  y.script = call => { y.tabs[0].url = 'https://www.youtube.com/results?search_query=two'; return y.defaultResult(call); };
  await y.click('collect-videos'); assert.equal(y.get('video-count').textContent, '0');
});

test('repeated collection enriches without resurrecting another panel deletion', async () => {
  const f = await panel({ tabs: [{ id: 10, active: true, url: 'https://www.youtube.com/results?search_query=one' }] }); let reads = 0;
  f.script = async call => {
    if (call.scroll) { await f.shared.handler({ type: 'delete', urls: [video(1).url] }); return { videos: [] }; }
    reads++;
    return { videos: reads === 1 ? [video(1)] : [video(1, 'Enriched'), video(2)], label: '검색 결과', single: reads > 1 };
  };
  await f.click('collect-videos'); await f.advance(800);
  assert.equal(f.get('video-count').textContent, '1'); assert.match(f.get('video-list').textContent, /Video 2/); assert.doesNotMatch(f.get('video-list').textContent, /Enriched/);
});

test('storage failures can be retried with refresh and mutation controls stay disabled until saved', async () => {
  const f = await panel(); const gate = deferred();
  f.runtimeHook = async (command, next) => { if (command.type === 'add') await gate.promise; return next(command); };
  f.get('manual-urls').value = video(1).url; await f.click('add-urls');
  assert.equal(f.get('add-urls').disabled, true); assert.equal(f.get('video-count').textContent, '0');
  gate.resolve(); await f.flush(); assert.equal(f.get('add-urls').disabled, false); assert.equal(f.get('video-count').textContent, '1');
  let fails = true; const shared = backend(); const original = shared.handler;
  shared.handler = command => fails ? Promise.reject(new Error('Offline')) : original(command);
  const broken = await panel({ shared }); assert.match(broken.get('notice').textContent, /Offline/); assert.equal(broken.get('add-urls').disabled, true);
  fails = false; await broken.click('refresh-context'); assert.equal(broken.get('add-urls').disabled, false);
});

test('source selection retains keyboard focus through rerender', async () => {
  const f = await panel(); await f.click('load-sources');
  const checkbox = f.get('source-list').children[0].children[0]; checkbox.focus(); await f.change(checkbox, false);
  assert.equal(f.document.activeElement.dataset.focusKey, 'source:s0'); assert.equal(f.get('source-selected').textContent, '1개 선택');
});

test('opening notebooks selects a unique inactive tab or asks for an explicit choice', async () => {
  const youtube = { id: 10, active: true, url: 'https://www.youtube.com/results?search_query=one' };
  const f = await panel({ tabs: [youtube, { id: 20, active: false, url: notebookUrl }] });
  await f.click('open-notebook'); assert.equal(f.get('notebook-target').value, '20'); assert.equal(f.created.length, 0);
  const many = await panel({ tabs: [{ ...youtube }, { id: 20, active: false, url: notebookUrl }, { id: 21, active: false, url: notebookUrl + '?authuser=1' }] });
  await many.click('open-notebook'); assert.equal(many.created.length, 0); assert.equal(many.get('notebook-target').value, ''); assert.equal(many.document.activeElement, many.get('notebook-target')); assert.match(many.get('notice').textContent, /여러 개/);
});

test('list rate limiting uses cooldown too and a repeated limit doubles the fallback delay', async () => {
  const f = await panel(); f.script = () => ({ error: 'Rate limit', code: 'RATE_LIMITED' });
  await f.click('load-sources'); assert.equal(f.get('load-sources').disabled, true); assert.equal(f.get('cooldown').hidden, false);
  await f.advance(31000); assert.equal(f.get('load-sources').disabled, false); assert.equal(f.calls.length, 1);
  await f.click('load-sources'); assert.equal(f.calls[1].retryDelay, 60000);
  await f.advance(31000); assert.equal(f.get('load-sources').disabled, true);
  await f.advance(30000); assert.equal(f.get('load-sources').disabled, false); assert.equal(f.calls.length, 2);
});

async function researchPanel(options = {}) {
  const f = await panel({ sourceCount: 4, omissions: [{ rowIndex: 4, title: 'Missing row', reason: 'Missing ID' }], ...options });
  f.script = call => {
    if (call.operation === 'text' && call.sourceId === 's2') return { error: 'Not available' };
    const result = f.defaultResult(call);
    if (call.operation === 'list') {
      Object.assign(result.sources[0], { kind: '유튜브', ...video(1, 'Public Video') });
      Object.assign(result.sources[1], { url: video(3).url, title: 'Private Document' });
      Object.assign(result.sources[3], { kind: '유튜브', ...video(2, 'Unchecked Video') });
    }
    return result;
  };
  await f.click('load-sources'); await f.click('extract-sources');
  const initial = f.script;
  f.script = call => call.operation === 'text' && call.sourceId === 's1' ? { error: 'Refresh failed' } : initial(call);
  await f.click('extract-sources');
  await f.change(f.get('source-list').children[3].children[0], false);
  await f.click('open-ai-copy');
  return f;
}

test('report and page copy carry only their own inputs and selected eligible evidence', async () => {
  const f = await researchPanel({ initial: { customTemplate: 'PRIVATE SAVED FORMAT', videos: [video(4, 'Global Video')] } });
  const before = f.calls.length;
  assert.equal(f.document.activeElement.id, 'analysis-notes');
  await f.click('copy-report');
  assert.match(f.clipboard, /한 줄 결론/); assert.doesNotMatch(f.clipboard, /## 분석 메모|PRIVATE SAVED FORMAT/);
  assert.match(f.clipboard, /\[S1\] Public Video: 최신/); assert.match(f.clipboard, /\[S2\] Private Document: 이전/);
  assert.match(f.clipboard, /\[S3\] Source 2: 본문 없음/); assert.match(f.clipboard, /확인하지 못한 소스: 1개/);
  assert.match(f.clipboard, /### \[S1\] Public Video[\s\S]*Text s0/);
  assert.match(f.clipboard, /### \[S2\] Private Document[\s\S]*Text s1/);
  assert.doesNotMatch(f.clipboard, /Unchecked Video|Global Video|Text s3/);
  await f.change('use-custom-template', true); await f.change('analysis-notes', 'PRIVATE DRAFT', 'input');
  await f.click('copy-report'); assert.match(f.clipboard, /PRIVATE DRAFT/); assert.match(f.clipboard, /PRIVATE SAVED FORMAT/);
  await f.click('purpose-page'); await f.change('reviewed-report', '  REVIEWED ARTICLE\n', 'input'); await f.click('copy-page');
  assert.match(f.clipboard, /  REVIEWED ARTICLE\n/); assert.match(f.clipboard, /Public Video: https:\/\/www\.youtube\.com\/watch\?v=00000000001/);
  assert.doesNotMatch(f.clipboard, /Text s|PRIVATE|Private Document|Unchecked Video|Global Video|notebook\.google|Refresh failed/);
  assert.equal(f.get('analysis-notes').value, 'PRIVATE DRAFT');
  assert.deepEqual(f.calls.slice(before).map(({ name, world }) => [name, world]), Array(3).fill(['probeNotebookContext', 'MAIN']));
  assert.deepEqual(f.created, []);
});

for (const purpose of ['report', 'page']) {
  test(`${purpose} refuses implicit same-URL account changes and lets new account draft proceed without old evidence`, async () => {
    const f = await researchPanel();
    await f.change('analysis-notes', 'OLD NOTES', 'input');
    await f.click('purpose-page'); await f.change('reviewed-report', 'OLD ARTICLE', 'input');
    await f.click(`purpose-${purpose}`); f.clipboard = 'Clipboard before switch';
    f.tabs[0].account = '1'; const before = f.calls.length;
    await f.click(`copy-${purpose}`);
    assert.equal(f.clipboard, 'Clipboard before switch'); assert.equal(f.get('analysis-notes').value, ''); assert.equal(f.get('reviewed-report').value, '');
    assert.match(f.get('notice').textContent, /계정.*바뀌/);
    assert.deepEqual(f.calls.slice(before).map(call => call.name), ['probeNotebookContext']);
    await f.click('copy-markdown'); assert.match(f.clipboard, /Text s0/);
    await f.click('purpose-report'); await f.change('analysis-notes', 'NEW NOTES', 'input'); await f.click('copy-report');
    assert.match(f.get('notice').textContent, /본문을 추출/); assert.match(f.clipboard, /Text s0/);
    await f.click('purpose-page'); await f.change('reviewed-report', 'NEW ARTICLE', 'input'); await f.click('copy-page');
    assert.match(f.clipboard, /NEW ARTICLE/); assert.doesNotMatch(f.clipboard, /OLD|Public Video|00000000001|Text s/);
  });
}

test('a failed local lookup and clipboard failure preserve drafts and make retry possible', async () => {
  const f = await researchPanel();
  await f.change('analysis-notes', 'PRESERVE NOTES', 'input'); await f.click('purpose-page');
  await f.change('reviewed-report', 'PRESERVE ARTICLE', 'input'); f.clipboard = 'Prior clipboard';
  const next = f.script;
  f.script = call => { if (call.name === 'probeNotebookContext') throw Error('Permission denied'); return next(call); };
  await f.click('copy-page');
  assert.match(f.get('notice').textContent, /확인하지 못했습니다/); assert.equal(f.clipboard, 'Prior clipboard');
  assert.equal(f.get('analysis-notes').value, 'PRESERVE NOTES'); assert.equal(f.get('reviewed-report').value, 'PRESERVE ARTICLE');
  f.script = next; f.clipboardHook = () => { throw Error('Clipboard denied'); };
  await f.click('copy-page');
  assert.match(f.get('notice').textContent, /클립보드.*다시/); assert.equal(f.get('notice').className, 'notice error');
  assert.equal(f.clipboard, 'Prior clipboard'); assert.equal(f.get('reviewed-report').value, 'PRESERVE ARTICLE');
  f.clipboardHook = null; await f.click('copy-page');
  assert.match(f.clipboard, /PRESERVE ARTICLE/); assert.doesNotMatch(f.clipboard, /PRESERVE NOTES/);
});

test('a probe cannot approve copy after selection or observable navigation goes away and back', async () => {
  for (const switchKind of ['selection', 'navigation']) {
    const secondUrl = notebookUrl.replace('789abc', '789def');
    const f = await researchPanel({ tabs: [{ id: 20, url: notebookUrl, active: true }, { id: 21, url: secondUrl }] });
    await f.click('purpose-page'); await f.change('reviewed-report', 'OLD ARTICLE', 'input');
    const gate = deferred(), entered = deferred(); const next = f.script;
    f.script = call => {
      if (call.name !== 'probeNotebookContext') return next(call);
      entered.resolve(next(call)); return gate.promise;
    };
    await f.click('copy-page'); assert.equal(f.calls.at(-1).name, 'probeNotebookContext');
    const result = await entered.promise;
    if (switchKind === 'selection') {
      await f.change('notebook-target', '21'); await f.change('notebook-target', '20');
    } else {
      await f.navigate(20, secondUrl); await f.navigate(20, notebookUrl);
    }
    gate.resolve(result); await f.flush();
    assert.equal(f.clipboard, ''); assert.equal(f.get('reviewed-report').value, '');
    f.script = next; await f.click('open-ai-copy'); await f.change('reviewed-report', 'NEW ARTICLE', 'input'); await f.click('copy-page');
    assert.match(f.clipboard, /NEW ARTICLE/); assert.doesNotMatch(f.clipboard, /Public Video/);
  }
});

test('standalone reviewed article needs no lookup; a failed linked opening does not become standalone', async () => {
  const f = await panel({ tabs: [] }); await f.click('tab-sources'); await f.click('open-ai-copy'); await f.click('purpose-page');
  await f.click('copy-page'); assert.match(f.get('notice').textContent, /붙여 넣어/); assert.equal(f.clipboard, '');
  await f.change('reviewed-report', 'STANDALONE ARTICLE', 'input'); await f.click('copy-page');
  assert.match(f.clipboard, /STANDALONE ARTICLE/); assert.equal(f.calls.length, 0);
  const linked = await panel(); linked.queryHook = () => { throw Error('Lookup failed'); };
  await linked.click('open-ai-copy'); await linked.click('purpose-page');
  await linked.change('reviewed-report', 'NOT VERIFIED', 'input'); await linked.click('copy-page');
  assert.equal(linked.clipboard, ''); assert.match(linked.get('notice').textContent, /확인하지 못했습니다/);
  linked.queryHook = null; await linked.click('open-ai-copy'); assert.equal(linked.get('reviewed-report').disabled, false);
});

for (const discovery of ['rejected', 'pending']) {
  test(`${discovery} initial tab discovery cannot approve standalone copying; retry binds the active notebook`, async () => {
    const initial = deferred();
    const f = await panel({ queryHook: () => {
      if (discovery === 'rejected') throw Error('Initial tab discovery failed');
      return initial.promise;
    } });
    f.clipboard = 'Previous clipboard';
    await f.click('tab-sources'); await f.click('open-ai-copy');
    if (!f.get('ai-copy-editor').hidden) {
      await f.click('purpose-page'); await f.change('reviewed-report', 'UNVERIFIED ARTICLE', 'input'); await f.click('copy-page');
    }
    assert.equal(f.clipboard, 'Previous clipboard');
    assert.equal(f.get('ai-copy-editor').hidden, true);
    assert.match(f.get('notice').textContent, /확인.*다시/);
    f.queryHook = null; initial.resolve();
    await f.click('refresh-context'); await f.click('open-ai-copy'); await f.click('purpose-page');
    await f.change('reviewed-report', 'VERIFIED ARTICLE', 'input'); await f.click('copy-page');
    assert.match(f.clipboard, /VERIFIED ARTICLE/);
    assert.deepEqual(f.calls.map(({ name, tabId }) => [name, tabId]), Array(2).fill(['probeNotebookContext', 20]));
  });
}

test('a failed rediscovery keeps an automatically unbound draft and clipboard until retry', async () => {
  const f = await panel({ tabs: [] });
  await f.click('tab-sources'); await f.click('open-ai-copy'); await f.click('purpose-page');
  await f.change('reviewed-report', 'PRESERVED STANDALONE ARTICLE', 'input');
  f.clipboard = 'Previous clipboard'; f.queryHook = () => { throw Error('Discovery unavailable'); };
  await f.refresh(); await f.click('copy-page');
  assert.equal(f.clipboard, 'Previous clipboard');
  assert.equal(f.get('reviewed-report').value, 'PRESERVED STANDALONE ARTICLE');
  assert.match(f.get('notice').textContent, /확인.*다시/);
  f.queryHook = null; await f.click('refresh-context'); await f.click('copy-page');
  assert.match(f.clipboard, /PRESERVED STANDALONE ARTICLE/);
  assert.deepEqual(f.calls, []);
});

test('explicitly choosing no notebook permits standalone copy despite failed rediscovery', async () => {
  const f = await panel();
  await f.change('notebook-target', '');
  f.queryHook = () => { throw Error('Discovery unavailable'); };
  await f.refresh(); await f.click('open-ai-copy'); await f.click('purpose-page');
  await f.change('reviewed-report', 'EXPLICIT STANDALONE ARTICLE', 'input'); await f.click('copy-page');
  assert.match(f.clipboard, /EXPLICIT STANDALONE ARTICLE/);
  assert.deepEqual(f.calls, []);
});

test('a nonnumeric explicit account shows the numeric limit and cannot authorize a linked draft or copy', async () => {
  const f = await panel({ tabs: [{ id: 20, url: `${notebookUrl}?authuser=synthetic%40example.test`, active: true }] });
  f.clipboard = 'Previous clipboard';
  await f.click('open-ai-copy');
  assert.equal(f.get('ai-copy-editor').hidden, true);
  assert.equal(f.clipboard, 'Previous clipboard');
  assert.match(f.get('notice').textContent, /1~2자리 숫자/);
  assert.doesNotMatch(f.get('notice').textContent, /synthetic@example/);
});

test('same-URL reload during the probe postpones copy but preserves an unconfirmed draft', async () => {
  const f = await researchPanel();
  await f.click('purpose-page'); await f.change('reviewed-report', 'DRAFT DURING RELOAD', 'input');
  const gate = deferred(), next = f.script;
  f.script = call => call.name === 'probeNotebookContext' ? gate.promise : next(call);
  await f.click('copy-page');
  assert.equal(f.calls.at(-1).name, 'probeNotebookContext');
  const oldContext = next(f.calls.at(-1));
  await f.tabStatus(20, 'loading'); await f.tabStatus(20, 'complete');
  gate.resolve(oldContext); await f.flush();
  assert.equal(f.clipboard, ''); assert.equal(f.get('reviewed-report').value, 'DRAFT DURING RELOAD');
  assert.match(f.get('notice').textContent, /다시 시도/);
  f.script = next; await f.click('copy-page');
  assert.match(f.clipboard, /DRAFT DURING RELOAD/); assert.match(f.clipboard, /Public Video/);
});

test('two panels share saved templates but not edits, copy drafts, or failed changes', async () => {
  const shared = backend();
  const a = await researchPanel({ shared }), b = await researchPanel({ shared });
  const initial = shared.read();
  await b.change('analysis-notes', 'B PRIVATE NOTES', 'input');
  await b.change('custom-template', 'B UNSAVED EDIT', 'input');
  await a.change('custom-template', 'A SAVED FORMAT', 'input'); await a.click('save-template');
  await b.change('use-custom-template', true); await b.click('copy-report');
  assert.match(b.clipboard, /A SAVED FORMAT/); assert.match(b.clipboard, /B PRIVATE NOTES/); assert.doesNotMatch(b.clipboard, /B UNSAVED EDIT/);
  assert.equal(b.get('custom-template').value, 'B UNSAVED EDIT');
  const save = shared.storage.set;
  shared.storage.set = async () => { throw Error('Disk failure'); };
  await a.change('custom-template', 'A NEW FORMAT', 'input'); await a.click('save-template');
  assert.equal(a.get('notice').className, 'notice error'); assert.equal(a.get('custom-template').value, 'A NEW FORMAT');
  assert.deepEqual(shared.read(), { ...initial, customTemplate: 'A SAVED FORMAT' });
  shared.storage.set = save; await a.click('save-template'); await b.click('copy-report');
  assert.match(b.clipboard, /A NEW FORMAT/);
  await a.change('custom-template', '   ', 'input'); await a.click('save-template');
  assert.equal(a.get('notice').className, 'notice error'); assert.deepEqual(shared.read(), { ...initial, customTemplate: 'A NEW FORMAT' });
  await a.click('delete-template'); await b.click('copy-report');
  assert.match(b.clipboard, /한 줄 결론/); assert.match(b.clipboard, /B PRIVATE NOTES/); assert.doesNotMatch(b.clipboard, /A NEW FORMAT|B UNSAVED EDIT/);
  assert.equal(b.get('custom-template').value, 'B UNSAVED EDIT'); assert.deepEqual(shared.read(), initial);
  const reopened = await panel({ shared }); await reopened.click('open-ai-copy');
  assert.equal(reopened.get('analysis-notes').value, ''); assert.equal(reopened.get('reviewed-report').value, '');
});
