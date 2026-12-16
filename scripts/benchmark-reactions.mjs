// Synthetic transcript only. Include reading and parsing in the workload.
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isNote, readEntries, reactionsAfter } from './reactions.mjs'

const dir = mkdtempSync(join(tmpdir(), 'relay-benchmark-'))
try {
  const file = join(dir, 'sample.jsonl')
  const note = { type: 'attachment', attachment: { type: 'plugin_note', plugin: 'heads-up-relay', content: ['synthetic'] } }
  const reply = { type: 'assistant', message: { content: [{ type: 'text', text: 'example' }] } }
  const group = [note, ...Array(99).fill(reply)].map(row => JSON.stringify(row) + '\n').join('')
  writeFileSync(file, group.repeat(1000))
  const start = performance.now()
  const rows = readEntries(file)
  const parsed = performance.now()
  let notes = 0
  for (const [i, row] of rows.entries()) {
    if (!isNote(row)) continue
    notes++
    assert.equal(reactionsAfter(rows, i + 1, 20).length, 21)
  }
  assert.equal(notes, 1000)
  console.log({ rows: rows.length, notes, readAndParseMs: Math.round(parsed - start),
    inspectMs: Math.round(performance.now() - parsed), maxRssKiB: process.resourceUsage().maxRSS })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
