// Tests for .github/scripts/upstream-check.mjs: which releases it checks, and
// how it keeps one issue per change and one live check issue per compiled
// release, and what it accepts from a results file.
//
//   node --test tests/upstream-check.test.mjs

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  boundedChanges,
  commandText,
  isNewer,
  isOwnIssue,
  isRelease,
  issueBody,
  liveCheckBody,
  liveCheckIssueIn,
  liveCheckTitle,
  MATRIX_TITLE,
  matrixRow,
  needsIssue,
  parseResults,
  signatureOf,
  withRelease,
} from '../.github/scripts/upstream-check.mjs'

test('only release versions are checked', () => {
  for (const version of ['2.1.325', '2.2.0-beta.1', '10.0.0']) assert.equal(isRelease(version), true, version)
  for (const version of ['', 'latest', '2.1', '../2.1.325', '2.1.325/x', '--help', '2.1.325 ', undefined]) {
    assert.equal(isRelease(version), false, String(version))
  }
})

test('only releases after the baseline are newer', () => {
  assert.equal(isNewer('2.1.326', '2.1.325'), true)
  assert.equal(isNewer('2.2.0', '2.1.999'), true)
  assert.equal(isNewer('2.1.325', '2.1.325'), false)
  assert.equal(isNewer('2.1.311', '2.1.325'), false)
  assert.equal(isNewer('2.1.30', '2.1.299'), false)
})

test('the same change against the same baseline has the same signature', () => {
  const changed = ['viewKeys: ["line"] in the baseline, ["text"] in this build']
  const failed = [{ name: 'claude plugin test . (failed twice)', output: 'run one' }]
  assert.equal(signatureOf('2.1.325', changed, failed), signatureOf('2.1.325', changed, [{ ...failed[0], output: 'run two' }]))
  assert.notEqual(signatureOf('2.1.325', changed, failed), signatureOf('2.1.325', changed, []))
  assert.notEqual(signatureOf('2.1.325', changed, []), signatureOf('2.1.325', ['storeKeys: changed'], []))
  assert.notEqual(signatureOf('2.1.325', [], failed), signatureOf('2.1.330', [], failed))
})

test('a later release is added to the issue once, and nothing else changes', () => {
  const body = issueBody('2.1.326', '2.1.325', ['storeKeys: changed'], [], 'abc')
  const once = withRelease(body, '2.1.327')
  assert.match(once, /### Releases with this change\n\n- 2\.1\.326\n- 2\.1\.327\n\nSignature: `abc`$/)
  assert.equal(withRelease(once, '2.1.327'), once)
  assert.equal(withRelease(once, '2.1.326'), once)
  assert.equal(once.replace('- 2.1.327\n', ''), body)
})

test('a body saved with CRLF line endings still takes the release', () => {
  const body = issueBody('2.1.326', '2.1.325', ['storeKeys: changed'], [], 'abc').replace(/\n/g, '\r\n')
  assert.match(withRelease(body, '2.1.327'), /- 2\.1\.326\n- 2\.1\.327\n/)
})

test('the issue body names each change and failed check', () => {
  const body = issueBody('2.1.326', '2.1.325', ['entryKeys: changed'], [{ name: 'claude plugin validate .', output: 'error: x' }], 'sig')
  assert.match(body, /compared with 2\.1\.325/)
  assert.match(body, /```text\nentryKeys: changed\n```/)
  assert.match(body, /### `claude plugin validate \.` failed/)
  assert.match(body, /error: x/)
  assert.match(body, /Signature: `sig`$/)
})

test('check output cannot close its code fence', () => {
  const body = issueBody('2.1.326', '2.1.325', [], [{ name: 'claude plugin test .', output: 'a\n```\n@someone\n````' }], 'sig')
  assert.match(body, /\n`````text\na\n```\n@someone\n````\n`````\n/)
})

test('changed lines are quoted, so they cannot add markdown or mentions', () => {
  const body = issueBody('2.1.326', '2.1.325', ['viewKeys: @someone', '```', '### Next steps'], [], 'sig')
  assert.match(body, /\n````text\nviewKeys: @someone\n```\n### Next steps\n````\n/)
  assert.equal(body.match(/^### Next steps$/gm).length, 2)
})

const RESULT = {
  version: '2.1.326',
  changed: ['viewKeys: changed'],
  failed: [{ name: 'claude plugin validate .', output: 'error: x' }],
  compiled: false,
}
const results = releases => JSON.stringify({ releases })

test('a results file of the expected shape is read back as written', () => {
  assert.deepEqual(parseResults(results([RESULT])), [RESULT])
  assert.deepEqual(parseResults(results([])), [])
  assert.deepEqual(parseResults(results([{ ...RESULT, failed: [{ ...RESULT.failed[0], extra: 1 }] }])), [RESULT])
})

test('a results file of any other shape is refused', () => {
  const refused = {
    'not JSON': 'releases',
    'no list': JSON.stringify({ releases: 'all' }),
    'too many releases': results(Array.from({ length: 11 }, () => RESULT)),
    'a version that is a path': results([{ ...RESULT, version: '../2.1.326' }]),
    'changes that are not lines': results([{ ...RESULT, changed: [{ line: 'x' }] }]),
    'a change too long': results([{ ...RESULT, changed: ['x'.repeat(2001)] }]),
    'too many changes': results([{ ...RESULT, changed: Array.from({ length: 51 }, () => 'x') }]),
    'an unknown check': results([{ ...RESULT, failed: [{ name: 'gh issue create', output: 'x' }] }]),
    'output too long': results([{ ...RESULT, failed: [{ ...RESULT.failed[0], output: 'x'.repeat(4004) }] }]),
    'no failed list': results([{ ...RESULT, failed: undefined }]),
    'more failed checks than there are': results([{ ...RESULT, failed: [RESULT.failed[0], RESULT.failed[0], RESULT.failed[0]] }]),
    'no compiled flag': results([{ ...RESULT, compiled: undefined }]),
    'a compiled flag that is not a boolean': results([{ ...RESULT, compiled: 'false' }]),
  }
  for (const [name, text] of Object.entries(refused)) assert.throws(() => parseResults(text), undefined, name)
})

test('a large difference is cut to what a results file accepts, and still read back', () => {
  const changed = boundedChanges([`unescapedClosingTags: new in this build: ${'tag, '.repeat(1000)}`, ...Array.from({ length: 60 }, (_, i) => `fact${i}: changed`)])
  assert.equal(changed.length, 50)
  assert.equal(changed[0].length, 2000)
  assert.match(changed[0], / \.\.\.$/)
  assert.equal(changed.at(-1), '... and 12 more')
  assert.deepEqual(parseResults(results([{ ...RESULT, changed }]))[0].changed, changed)
  assert.deepEqual(boundedChanges(['viewKeys: changed']), ['viewKeys: changed'])
})

test('a compiled release needs an issue even when nothing it gives changed', () => {
  assert.equal(needsIssue({ changed: [], failed: [], compiled: true }), true)
  assert.equal(needsIssue({ changed: [], failed: [], compiled: false }), false)
  assert.equal(needsIssue({ changed: ['storeKeys: changed'], failed: [], compiled: false }), true)
  assert.equal(needsIssue({ changed: [], failed: RESULT.failed, compiled: false }), true)
  assert.deepEqual(parseResults(results([{ version: '2.1.339', changed: [], failed: [], compiled: true }])), [
    { version: '2.1.339', changed: [], failed: [], compiled: true },
  ])
})

const BOT = { is_bot: true, login: 'app/github-actions' }

test('a compiled release gets one live check issue, open or closed', () => {
  const title = liveCheckTitle('2.1.339')
  assert.equal(title, 'Claude Code 2.1.339 needs a live relay check')
  const issues = [
    { number: 1, state: 'CLOSED', title: liveCheckTitle('2.1.338'), author: BOT },
    { number: 2, state: 'OPEN', title, author: { is_bot: false, login: 'someone' } },
    { number: 3, state: 'CLOSED', title, author: BOT },
    { number: 4, state: 'OPEN', title: 'Claude Code 2.1.339 changes what heads-up-relay relies on', author: BOT },
  ]
  assert.equal(liveCheckIssueIn(issues, '2.1.339').number, 3)
  assert.equal(liveCheckIssueIn(issues, '2.1.340'), undefined)
  assert.equal(liveCheckIssueIn(issues.slice(1, 2), '2.1.339'), undefined)
})

test('the live check issue links the checklist and says whether the readable facts matched', () => {
  const guide = 'https://github.com/o/r/blob/HEAD/CONTRIBUTING.md#checking-a-release-in-a-live-session'
  const matched = liveCheckBody('2.1.339', '2.1.337', true, guide)
  assert.ok(matched.includes(`](${guide})`))
  assert.match(matched, /reference build is 2\.1\.337/)
  assert.ok(matched.includes(matrixRow('2.1.339', true)))
  assert.match(liveCheckBody('2.1.339', '2.1.337', false, guide), /inspect the separate change report/)
})

test('only issues the workflow opened are matched', () => {
  assert.equal(isOwnIssue({ author: { is_bot: true, login: 'app/github-actions' } }), true)
  assert.equal(isOwnIssue({ author: { is_bot: true, login: 'github-actions[bot]' } }), true)
  assert.equal(isOwnIssue({ author: { is_bot: false, login: 'github-actions' } }), false)
  assert.equal(isOwnIssue({ author: { is_bot: true, login: 'app/github-actions-helper' } }), false)
  assert.equal(isOwnIssue({}), false)
})

test('workflow command text stays on one line', () => {
  assert.equal(commandText('50% done\r\nnext'), '50%25 done%0D%0Anext')
})

test('the baseline names the release CI is pinned to', () => {
  const baseline = JSON.parse(readFileSync(new URL('../.github/reviewer-facts.json', import.meta.url), 'utf8'))
  const ci = JSON.parse(readFileSync(new URL('../.github/ci/package.json', import.meta.url), 'utf8'))
  assert.equal(baseline.release, ci.dependencies['@anthropic-ai/claude-code'])
})

test('checklists retain one entry per exact release and ignore lookalikes', () => {
  const issue = { number: 7, state: 'OPEN', title: MATRIX_TITLE, author: BOT, body: matrixRow('2.1.347', true).replace('[ ]', '[x]') }
  assert.equal(liveCheckIssueIn([issue], '2.1.347'), issue)
  assert.equal(liveCheckIssueIn([issue], '2.1.34'), undefined)
  assert.equal(liveCheckIssueIn([{ ...issue, author: {} }], '2.1.347'), undefined)
})
