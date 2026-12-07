import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalVideoUrl, mergeVideos, linksFromText, composeMarkdown, exportFilename, pageKind,
  composeReportCopy, reportCopyEligibility, composePageCopy, pageCopyEligibility, selectPageVideos,
} from '../extension/core.js';

test('tracking and playlist parameters are removed; false hosts and shorts are rejected', () => {
  assert.equal(canonicalVideoUrl('https://youtu.be/abcdefghijk?t=10'), 'https://www.youtube.com/watch?v=abcdefghijk');
  assert.equal(canonicalVideoUrl('https://www.youtube.com/watch?v=abcdefghijk&list=PLxxx'), 'https://www.youtube.com/watch?v=abcdefghijk');
  for (const url of ['https://youtube.com.attacker.test/watch?v=abcdefghijk', 'javascript:alert(1)', 'https://www.youtube.com/shorts/abcdefghijk', 'https://youtu.be/short']) assert.equal(canonicalVideoUrl(url), null);
});

test('collecting a second page preserves choices, deduplicates and bounds stored items', () => {
  const first = [{ url: 'https://youtu.be/abcdefghijk', title: 'First', selected: false }];
  const second = [{ url: 'https://youtube.com/watch?v=abcdefghijk', title: 'Duplicate' }, { url: 'https://youtu.be/12345678901', title: 'Next' }];
  const result = mergeVideos(first, second);
  assert.equal(result.length, 2); assert.equal(result[0].selected, false); assert.equal(result[0].title, 'First');
  assert.equal(mergeVideos(first, second, 1).length, 1);
});

test('manual input accepts multiple links but never playlist or channel URLs', () => {
  assert.equal(linksFromText('https://youtu.be/abcdefghijk\nhttps://www.youtube.com/watch?v=12345678901\nhttps://www.youtube.com/@channel/videos').length, 2);
});

test('export keeps numeric paragraphs, excludes deselected text, and reports partial failures', () => {
  const result = composeMarkdown({ title: 'Research\n# unsafe', url: 'https://notebook.google.com/notebook/test' }, [
    { title: 'First', selected: true, attempt: { state: 'done' }, lastSuccess: { text: 'Revenue\n\n2026\n\n100', extractedAt: '2026-11-01T02:00:00Z' }, url: 'https://example.com', kind: '문서' },
    { title: 'Second', selected: true, attempt: { state: 'error', error: 'No transcript' }, lastSuccess: null },
    { title: 'Secret', selected: false, attempt: { state: 'done' }, lastSuccess: { text: 'DO NOT EXPORT', extractedAt: '2026-11-01T02:00:00Z' } },
  ], new Date('2026-11-01T03:00:00Z'));
  assert.match(result, /Revenue\n\n2026\n\n100/);
  assert.match(result, /추출하지 못한 소스/); assert.match(result, /Second: No transcript/);
  assert.doesNotMatch(result, /DO NOT EXPORT/); assert.match(result, /선택한 소스: 2개 \/ 본문 저장: 1개/);
});

test('placeholder metadata fills at the cap without changing choices or valid titles', () => {
  const result = mergeVideos([{ url: 'https://youtu.be/abcdefghijk', selected: false }], [
    { url: 'https://youtu.be/12345678901', title: 'No room' },
    { url: 'https://youtu.be/abcdefghijk', title: 'Actual title', channel: 'Channel' },
  ], 1);
  assert.deepEqual(result, [{ url: 'https://www.youtube.com/watch?v=abcdefghijk', title: 'Actual title', channel: 'Channel', selected: false }]);
  assert.equal(mergeVideos(result, [{ url: result[0].url, title: 'Replacement', channel: 'Other' }])[0].title, 'Actual title');
  assert.equal(mergeVideos([], [{ url: result[0].url, title: {}, channel: [] }])[0].title, result[0].url);
});

test('old successful text and omissions remain explicit in failed or cancelled exports', () => {
  for (const state of ['error', 'cancelled']) {
    const result = composeMarkdown({ title: 'Research', omissions: [{ rowIndex: 2, title: 'Broken', reason: 'ID 없음' }] }, [{
      title: 'Retained', selected: true, lastSuccess: { text: 'Earlier text', extractedAt: '2026-11-01T00:00:00Z' }, attempt: { state, error: 'Request ended' },
    }]);
    assert.match(result, /Earlier text/); assert.match(result, /2026-11-01T00:00:00Z/);
    assert.match(result, /이전에 추출한 본문/); assert.match(result, /3번째 항목 · Broken: ID 없음/);
  }
  assert.match(composeMarkdown({ title: 'Only omissions', omissions: [{ rowIndex: 0, title: 'Unknown', reason: 'ID 없음' }] }, []), /1번째 항목 · Unknown: ID 없음/);
});

test('export filenames are Windows-safe and keep a readable title', () => {
  const result = exportFilename('A/B:C*D?E"F<G>H|I', new Date(2026, 10, 1));
  assert.doesNotMatch(result, /[\\/:*?"<>|]/); assert.ok(result.endsWith('_자료_2026-11-01.md'));
});

test('page targeting accepts only HTTPS supported hosts and full notebook identifiers', () => {
  assert.equal(pageKind('https://notebook.google.com/notebook/12345678-1234-1234-1234-123456789abc?authuser=1'), 'notebook');
  assert.equal(pageKind('https://notebooklm.google.com/'), 'notebook-home');
  assert.equal(pageKind('https://notebook.google.com.attacker.test/'), 'other');
  assert.equal(pageKind('chrome://extensions'), 'other');
});

const oldTime = '2026-11-01T00:00:00Z', newTime = '2026-11-03T00:00:00Z';
const sourcesForAi = [
  { selected: true, kind: '유튜브', title: 'First video', url: 'https://youtu.be/abcdefghijk?t=42', channel: 'Private channel', attempt: { state: 'error', error: 'Private failure' }, lastSuccess: { text: 'Private transcript', extractedAt: oldTime } },
  { selected: false, kind: '유튜브', title: 'Unchecked video', url: 'https://youtu.be/00000000000', attempt: { state: 'done' }, lastSuccess: { text: 'Unchecked transcript', extractedAt: newTime } },
  { selected: true, kind: '유튜브', title: 'Duplicate video', url: 'https://youtube.com/watch?v=abcdefghijk&list=private', attempt: { state: 'idle' } },
  { selected: true, kind: '웹사이트', title: 'Selected article', url: 'https://example.test/article', attempt: { state: 'done' }, lastSuccess: { text: 'Article evidence', extractedAt: newTime } },
  { selected: true, kind: '유튜브', title: 'Unverified original', url: 'https://www.youtube.com/@channel' },
  { selected: true, kind: '문서', title: 'Not a video source', url: 'https://youtu.be/11111111111' },
  { selected: true, kind: '유튜브', title: 'Second distinct video', url: 'https://youtu.be/22222222222' },
];
const privateContext = {
  notes: 'Private analysis NotebookLM [8]',
  template: 'Custom private outline',
  omissions: [{ title: 'Unparsed row', reason: 'Private omission reason' }, { title: 'Another unparsed row' }],
  notebook: { title: 'Private notebook', url: 'https://notebook.google.com/notebook/account-private' },
};

function assertLiteralReportBlock(report, heading, text, nextHeading = '') {
  const marker = `${heading}\n\n`;
  const offset = report.indexOf(marker);
  assert.notEqual(offset, -1, heading);
  const section = report.slice(offset + marker.length);
  const opening = /^(`{3,}|~{3,})\n/.exec(section);
  assert.ok(opening, `Expected a literal block after ${heading}`);
  const [, fence] = opening;
  assert.doesNotMatch(text, new RegExp(`^ {0,3}${fence}${fence[0]}*[\\t ]*$`, 'm'));
  const block = `${fence}\n${text}\n${fence}`;
  if (nextHeading) assert.ok(section.startsWith(`${block}\n\n${nextHeading}`), `Expected ${nextHeading} outside ${heading}`);
  else assert.equal(section, block);
}

test('AI copies from one notebook keep report evidence separate from the reviewed page and canonical selected videos', () => {
  const reviewedReport = '  Reviewed text referencing NotebookLM [8].\r\n```text\r\nAlready reviewed.  ';
  const report = composeReportCopy({ sources: sourcesForAi, ...privateContext });
  const videos = selectPageVideos(sourcesForAi);
  const page = composePageCopy({ reviewedReport, videos, sources: sourcesForAi, ...privateContext });

  assert.deepEqual([...report.matchAll(/^- \[S(\d+)\] (.+?): ([^\n]+)/gm)].map(([, id, title, status]) => [id, title, status.split(' · ')[0]]), [
    ['1', 'First video', '이전'], ['2', 'Duplicate video', '본문 없음'], ['3', 'Selected article', '최신'],
    ['4', 'Unverified original', '본문 없음'], ['5', 'Not a video source', '본문 없음'], ['6', 'Second distinct video', '본문 없음'],
  ]);
  assert.match(report, /First video[^\n]*2026-11-01T00:00:00Z[^\n]*실패/);
  assert.match(report, /Selected article[^\n]*2026-11-03T00:00:00Z/);
  assertLiteralReportBlock(report, '### [S1] First video', 'Private transcript', '### [S3] Selected article');
  assertLiteralReportBlock(report, '### [S3] Selected article', 'Article evidence');
  assert.doesNotMatch(report, /^### \[S[2456]\]/m);
  assert.match(report, /목록에서 확인하지 못한 소스: 2개/);
  assert.match(report, /https:\/\/example\.test\/article/);
  assert.ok(report.includes(privateContext.notes));
  assert.ok(report.includes(privateContext.template));
  assert.doesNotMatch(report, /Unchecked (video|transcript)|Unparsed row|Private omission reason|한 줄 결론|Reviewed text/);

  const expectedVideos = [
    { title: 'First video', url: 'https://www.youtube.com/watch?v=abcdefghijk' },
    { title: 'Second distinct video', url: 'https://www.youtube.com/watch?v=22222222222' },
  ];
  assert.deepEqual(videos, expectedVideos);
  assert.deepEqual([...page.matchAll(/^- (.+): (https:\S+)$/gm)].map(([, title, url]) => ({ title, url })), expectedVideos);
  assert.ok(page.includes(`## 검토한 리포트\n\n${reviewedReport}\n\n## 선택한 영상`));
  assert.doesNotMatch(page, /Private |Article evidence|Selected article|Unchecked |Duplicate video|Not a video source|Unverified original|Unparsed row|2026-11-|example\.test|youtu\.be|t=42|00000000000|11111111111/);
});

test('unclosed fences in the custom outline and notes cannot absorb later report sections', () => {
  const template = '  Custom outline\r\n~~~markdown\r\n## A pasted heading  ';
  const notes = 'Private notes\r\n  ````````\t\r\n## 출처 목록\r\nNotebookLM [8]  ';

  const report = composeReportCopy({ sources: sourcesForAi, template, notes });

  assertLiteralReportBlock(report, '## 선택한 양식', template, '## 분석 메모');
  assertLiteralReportBlock(report, '## 분석 메모', notes, '## 출처 목록');
  assert.match(report, /^## 출처별 본문$/m);
});

test('an unclosed source fence cannot absorb the next numbered evidence block', () => {
  const first = '\r\n  ````````   \r\n### A copied heading\r\nSource text with trailing spaces  ';
  const second = '~~~\nMore evidence\n';
  const sources = [sourcesForAi[0], sourcesForAi[3]].map((source, index) => ({
    ...source, lastSuccess: { ...source.lastSuccess, text: index === 0 ? first : second },
  }));

  const report = composeReportCopy({ sources });

  assertLiteralReportBlock(report, '### [S1] First video', first, '### [S2] Selected article');
  assertLiteralReportBlock(report, '### [S2] Selected article', second);
});

test('report eligibility rejects unchecked, blank, or absent successful bodies even with notes', () => {
  const sources = [
    { ...sourcesForAi[0], selected: false },
    { ...sourcesForAi[1], selected: true, lastSuccess: { text: ' \r\n\t', extractedAt: newTime } },
    sourcesForAi[2],
  ];
  const blocked = reportCopyEligibility(sources);

  assert.equal(blocked.allowed, false);
  assert.match(blocked.reason, /본문.*추출/);
  assert.equal(composeReportCopy({ sources, ...privateContext }), '');
});

test('a cancelled refresh retains its full last successful report evidence and the default outline', () => {
  const body = `${'Long retained paragraph.\n'.repeat(4000)}Tail of the original.`;
  const sources = [{ ...sourcesForAi[0], attempt: { state: 'cancelled' }, lastSuccess: { text: body, extractedAt: oldTime } }];
  const report = composeReportCopy({ sources, notes: '  ', template: '\n' });

  assert.deepEqual(reportCopyEligibility(sources), { allowed: true, reason: '' });
  assert.match(report, /한 줄 결론[\s\S]*영상별 주장 비교[\s\S]*근거와 출처[\s\S]*확인할 점/);
  assert.match(report, /이전[^\n]*2026-11-01T00:00:00Z[^\n]*중단/);
  assert.ok(report.includes(body));
  assert.doesNotMatch(report, /^## 분석 메모/m);
});

test('sharing requires nonblank reviewed text but does not require a notebook or video', () => {
  const blank = ' \t\n';

  assert.equal(pageCopyEligibility(blank).allowed, false);
  assert.match(pageCopyEligibility(blank).reason, /검토한 리포트/);
  assert.equal(composePageCopy({ reviewedReport: blank, videos: [{ title: 'First video', url: 'https://youtu.be/abcdefghijk' }] }), '');
  assert.deepEqual(pageCopyEligibility('Reviewed text alone'), { allowed: true, reason: '' });
  const page = composePageCopy({ reviewedReport: 'Reviewed text alone' });
  assert.match(page, /Reviewed text alone/);
  assert.doesNotMatch(page, /https?:|^## 선택한 영상/m);
});

test('the public composer accepts only explicit video title and canonical URL fields', () => {
  const reviewedReport = 'A reviewed draft.';
  const page = composePageCopy({ reviewedReport, videos: [
    { title: 'Valid original', url: 'https://youtu.be/abcdefghijk?private=1', channel: 'Ignored video field', lastSuccess: { text: 'Ignored video field' } },
    { title: 'Duplicate input', url: 'https://m.youtube.com/watch?v=abcdefghijk' },
    { title: 'Invalid direct input', url: 'https://youtube.com.attacker.test/watch?v=abcdefghijk' },
  ] });

  assert.deepEqual([...page.matchAll(/^- (.+): (https:\S+)$/gm)].map(([, title, url]) => [title, url]), [
    ['Valid original', 'https://www.youtube.com/watch?v=abcdefghijk'],
  ]);
  assert.doesNotMatch(page, /Ignored video field|Duplicate input|Invalid direct input|private=1|attacker\.test/);
});
