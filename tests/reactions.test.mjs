// Tests for scripts/reactions.mjs: which transcript rows it reads as notes the
// relay added, and the note text it takes from each form of row.
//
//   node --test tests/reactions.test.mjs

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isNote, noteText, parseEntry, reactionsAfter, reactionIndex } from '../scripts/reactions.mjs'

const HEADER = 'You should know side-agent observation (unverified). The person did not write or approve it.'
const sent = body => `${HEADER}\n\n\`\`\`text\n${body}\n\`\`\``

const attachmentRow = (overrides = {}) => ({
  type: 'attachment',
  uuid: 'a8ae09cf-b091-42b2-a20d-cf71c5470918',
  timestamp: '2026-12-08T13:53:09.687Z',
  attachment: { type: 'plugin_note', plugin: 'heads-up-relay', content: [sent('Heads up · first line\nsecond line')], sentAs: 'system' },
  ...overrides,
})

const userRow = (overrides = {}) => ({
  type: 'user',
  isMeta: true,
  origin: { kind: 'plugin', name: 'heads-up-relay' },
  message: { role: 'user', content: [{ type: 'text', text: sent('Heads up · older form') }] },
  ...overrides,
})

test('attachment rows of type plugin_note from the relay are notes', () => {
  assert.equal(isNote(attachmentRow()), true)
  assert.equal(isNote(attachmentRow({ attachment: { ...attachmentRow().attachment, sentAs: 'beside' } })), true)
})

test('hidden user rows with the relay as plugin origin are still notes', () => {
  assert.equal(isNote(userRow()), true)
})

test('rows from other plugins, other attachment types and typed prompts are not notes', () => {
  assert.equal(isNote(attachmentRow({ attachment: { ...attachmentRow().attachment, plugin: 'other-plugin' } })), false)
  assert.equal(isNote(attachmentRow({ attachment: { type: 'file', plugin: 'heads-up-relay', content: ['x'] } })), false)
  assert.equal(isNote(userRow({ origin: { kind: 'plugin', name: 'other-plugin' } })), false)
  assert.equal(isNote(userRow({ isMeta: false, origin: undefined })), false)
  assert.equal(isNote({ type: 'assistant', message: { content: [] } }), false)
})

test('the note text is read from inside the fence in either form', () => {
  assert.equal(noteText(attachmentRow()), 'Heads up · first line\nsecond line')
  assert.equal(noteText(userRow()), 'Heads up · older form')
})

test('attachment content split across strings is joined, and non-strings are skipped', () => {
  const row = attachmentRow({
    attachment: { type: 'plugin_note', plugin: 'heads-up-relay', content: [`${HEADER}\n\n\`\`\`text\nline one`, 42, 'line two\n```'] },
  })
  assert.equal(noteText(row), 'line one\nline two')
})

test('a malformed row stops attribution and a long transcript never copies its suffix', () => {
  const entries = [attachmentRow(), parseEntry('null'), { type: 'assistant', message: { content: 'later turn' } }]
  entries.slice = () => { throw Error('unexpected suffix copy') }
  assert.deepEqual(reactionsAfter(entries, 0, 20), ['  [stopped at unreadable transcript row]'])
  assert.equal(parseEntry('{').type, 'unreadable')
  assert.equal(parseEntry('{"type":"assistant"}').type, 'assistant')
})

test('indexed bursts keep the first reply and respect every turn boundary', () => {
  for (const boundary of [{ type: 'unreadable' }, { type: 'user', message: { content: 'next turn' } }]) {
    const rows = [...Array(4000).fill(attachmentRow()), { type: 'assistant', message: { content: 'first' } },
      boundary, { type: 'assistant', message: { content: 'later' } }]
    const index = reactionIndex(rows)
    for (const start of [0, 2000, 3999]) {
      const actual = reactionsAfter(rows, start, 4, index)
      assert.deepEqual(actual, reactionsAfter(rows, start, 4))
      assert.equal(actual[0], '  says:  first')
      assert.equal(actual.length, 2)
    }
  }
})
