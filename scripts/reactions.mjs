#!/usr/bin/env node
// Shows how the main agent went on after each note heads-up-relay added to a
// session: the note, then the agent's text and tool calls up to the end of
// that turn (the next prompt the person typed). Each note is headed by its
// row's uuid, which the relay's debug log names when it adds the note.
//
// Run with Node 24 or later, which loads hooks/note.ts directly:
//   node scripts/reactions.mjs <session.jsonl | session id> [--steps N]

import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { cleanText } from '../hooks/note.ts'

const RELAY = 'heads-up-relay'
const DEFAULT_STEPS = 20
const TEXT_CHARS = 400
const SESSION_ID = /^[\w-]+$/

const usage = () => {
  process.stderr.write('usage: node scripts/reactions.mjs <session.jsonl | session id> [--steps N]\n')
  process.exit(2)
}

/** The transcript file for a path or a session id under ~/.claude/projects. */
function transcriptPath(target) {
  if (existsSync(target)) return target
  if (!SESSION_ID.test(target)) throw new Error(`not a transcript path or a session id: ${target}`)
  const projects = join(homedir(), '.claude', 'projects')
  for (const folder of readdirSync(projects)) {
    const candidate = join(projects, folder, `${target}.jsonl`)
    if (existsSync(candidate)) return candidate
  }
  throw new Error(`no transcript found for ${target}`)
}

export function parseEntry(line) {
  try {
    const row = JSON.parse(line)
    if (row && typeof row.type === 'string') return row
  } catch { /* An incomplete row may conceal the next typed prompt. */ }
  return { type: 'unreadable' }
}

export function readEntries(path) {
  return readFileSync(path, 'utf8').split('\n').filter(line => line.trim()).map(parseEntry)
}

const blocksOf = entry => {
  const content = entry?.message?.content
  if (typeof content === 'string') return [{ type: 'text', text: content }]
  return Array.isArray(content) ? content.filter(block => block && typeof block === 'object') : []
}

/**
 * A row holding a note the relay added. Claude Code 2.1.326 and later record it as an attachment of type
 * plugin_note; earlier releases wrote a hidden user row with a plugin origin.
 */
const isAttachmentNote = entry =>
  entry.type === 'attachment' && entry.attachment?.type === 'plugin_note' && entry.attachment?.plugin === RELAY

const isUserRowNote = entry =>
  entry.type === 'user' && entry.isMeta === true && entry.origin?.kind === 'plugin' && entry.origin?.name === RELAY

export const isNote = entry => isAttachmentNote(entry) || isUserRowNote(entry)

/** The text the relay sent, whichever form the row takes. */
function sentText(entry) {
  if (isAttachmentNote(entry)) {
    const content = entry.attachment.content
    return Array.isArray(content) ? content.filter(part => typeof part === 'string').join('\n') : String(content ?? '')
  }
  return blocksOf(entry).find(block => block.type === 'text')?.text ?? ''
}

/** A prompt the person typed: a user row that is neither hidden nor a tool result. */
const isTypedPrompt = entry =>
  entry.type === 'user' &&
  entry.isMeta !== true &&
  !entry.isSidechain &&
  blocksOf(entry).some(block => block.type === 'text') &&
  !blocksOf(entry).some(block => block.type === 'tool_result')

/** The note's own text, from inside the fence the relay puts it in. */
export function noteText(entry) {
  const text = printable(sentText(entry))
  const lines = text.split('\n')
  const open = lines.findIndex(line => /^`{3,}text$/.test(line))
  if (open === -1) return text
  const fence = lines[open].slice(0, -'text'.length)
  const close = lines.indexOf(fence, open + 1)
  return lines.slice(open + 1, close === -1 ? undefined : close).join('\n')
}

/** Transcript text cleaned as the relay cleans a note, so it cannot drive or hide anything in the terminal. */
const printable = text => cleanText(String(text), Infinity)

const short = (text, max = TEXT_CHARS) => {
  const flat = printable(text).replace(/\s+/g, ' ').trim()
  return flat.length <= max ? flat : `${flat.slice(0, max)} …`
}

/** What a tool call was asked to do, in a few words. */
function callSummary(block) {
  const input = block.input ?? {}
  const detail = input.command ?? input.file_path ?? input.path ?? input.pattern ?? input.description ?? ''
  return `${block.name}${detail ? `: ${short(detail, 140)}` : ''}`
}

// Skip non-response runs once, even when many notes precede the same reply.
// Never jump across an unreadable row or the next user prompt.
export function reactionIndex(entries) {
  const next = new Uint32Array(entries.length + 1)
  next[entries.length] = entries.length
  for (let i = entries.length - 1; i >= 0; i--) {
    const row = entries[i]
    const stop = row.type === 'unreadable' || isTypedPrompt(row)
    const reply = row.type === 'assistant' && !row.isSidechain && blocksOf(row).some(block =>
      block.type === 'tool_use' || (block.type === 'text' && typeof block.text === 'string' && block.text.trim()))
    next[i] = stop || reply ? i : next[i + 1]
  }
  return next
}

export function reactionsAfter(entries, start, maxSteps, next) {
  const lines = []
  for (let index = start + 1; index < entries.length; index++) {
    if (next) {
      index = next[index]
      if (index >= entries.length) break
    }
    const entry = entries[index]
    if (entry.type === 'unreadable') {
      lines.push('  [stopped at unreadable transcript row]')
      return lines
    }
    if (isTypedPrompt(entry)) {
      lines.push('  [turn ended: next typed prompt]')
      return lines
    }
    if (entry.type !== 'assistant' || entry.isSidechain) continue
    for (const block of blocksOf(entry)) {
      if (lines.length >= maxSteps) {
        lines.push(`  [stopped after ${maxSteps} steps]`)
        return lines
      }
      if (block.type === 'text' && typeof block.text === 'string' && block.text.trim()) lines.push(`  says:  ${short(block.text)}`)
      if (block.type === 'tool_use') lines.push(`  calls: ${callSummary(block)}`)
    }
  }
  lines.push('  [end of transcript]')
  return lines
}

function main(argv) {
  const [target, ...rest] = argv
  if (!target) usage()
  const stepsAt = rest.indexOf('--steps')
  const maxSteps = stepsAt === -1 ? DEFAULT_STEPS : Number(rest[stepsAt + 1])
  if (!Number.isInteger(maxSteps) || maxSteps < 1) usage()

  const path = transcriptPath(target)
  const entries = readEntries(path)
  const notes = entries.flatMap((entry, index) => (isNote(entry) ? [index] : []))

  process.stdout.write(`${path}\n${notes.length} note(s) from ${RELAY}\n`)
  const next = notes.length > 1 ? reactionIndex(entries) : undefined
  for (const index of notes) {
    const entry = entries[index]
    process.stdout.write(`\n== ${entry.timestamp ?? 'unstamped'} ${printable(entry.uuid ?? 'no uuid')}\n`)
    for (const line of noteText(entry).split('\n')) process.stdout.write(`  > ${line}\n`)
    process.stdout.write('  -- then:\n')
    for (const line of reactionsAfter(entries, index, maxSteps, next)) process.stdout.write(`${line}\n`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`reactions: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  }
}
