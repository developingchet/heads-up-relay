# Changelog

## 0.1.0 - 2026-12-21

- The release check no longer reports a compiled build that drops `known`, `typedPastInARow` or
  `looksToSkip`. The relay passes these reviewer counters through without reading them, so Claude Code 2.1.341
  and later were listed as changing something the relay relies on.
- A subagent that starts between the reviewer's offer of a note and its `seen` record no longer causes a
  warning that the note could not be read.
- The manifest declares the Claude Code floor the README states, 2.1.287 or later.

## 0.0.10 - 2026-12-20

- Accept the reviewer store keys `lastShownAt` and `unusedInARow`. Claude Code 2.1.341 and later write
  them, so a session on those builds could log an unknown-key warning and set the status line to
  `notes not forwarded` although notes were still delivered.

## 0.0.9 - 2026-12-16

- Correlate reviewer writes in either order and report later request activity separately from row acceptance.
- Index grouped notes and preserve the first response in transcript analysis.

- Reset delivery warnings on conversation changes and expose content-free `/relay-status` diagnostics.
- Add compact receipts, stop reaction attribution at malformed rows and group pending live checks.
- Verify genuine reviewer delivery and verbatim recall in interactive Claude Code 2.1.345, 2.1.347, 2.1.348 and 2.1.349 sessions on Windows.

## 0.0.8 - 2026-12-08

- `scripts/reactions.mjs` finds notes again. Claude Code 2.1.326 and later record a relayed note as an
  `attachment` row of type `plugin_note`, which the script did not read, so it listed no notes; it now reads
  that form and the hidden user row of earlier releases.
- Checked against Claude Code 2.1.337, the `latest` release, which CI now runs and the release baseline is
  read from. The relay itself is unchanged.
- 2.1.339, on the `next` tag, carries its hooks modules compiled, without their source, so the release check
  could no longer read the reviewer's code and reported every fact about it as gone. In 2.1.339 the
  reviewer's store holds the same keys and entries, and a note it showed was relayed and read by the next
  request. The check now tells such a build apart (`moduleSource: false`) and reads what one still shows:
  that the build holds each name the relay reads from the reviewer's storage, and the closing tags. A fact a
  build cannot give reads `not read` in a difference. Against a baseline read from source, such a build is
  compared only on those, so the switch alone is not reported as a difference; a build with source against
  a compiled baseline still is.
- Since a compiled build cannot show how the reviewer stores a note, the release check opens an issue for
  each such release, `Claude Code <version> needs a live relay check`, once per release and whether or not
  its names and tags matched. It links the new checklist in `CONTRIBUTING.md` for checking a release in a
  live session: the relay's receipt in the transcript, no relay warning, the note in the next request, and
  the reviewer's store keys.
- 2.1.332 and 2.1.333 added a `classic.SessionEnd` hook and `settings.read` and `flag.value` calls to the
  reviewer. The hook only marks which sessions its own `session.end` cleanup runs for, `flag.value` picks the
  prompt of its side model, and `settings.read` lets it say when its notes were turned off in settings.
  Nothing the relay reads changed.
- The closing tags `diff` and `files` come from `/ship`'s prompt for pull request texts, and `findings` from
  the prompts that match an automated review's results against known bugs and earlier comments. Each escapes
  those tags, or every `<`, in the text it wraps, so they stay unescaped here and join the baseline.

## 0.0.7 - 2026-11-20

- A note written to the transcript (with `receipt: expanded`, in `log` mode, or when a held note cannot be
  appended) is written one entry per line. Claude Code draws each entry a plugin logs as one row, with every
  line break in it shown as `�`, so a note logged whole ran together on one row. A line longer than the
  2,000 UTF-16 code units Claude Code draws of an entry goes on in the next, broken at a space in the
  entry's second half where there is one and between characters otherwise, and a note that would take more
  than 100 entries stops at the 100th, `│ …`. The copy the main agent reads is unchanged.

## 0.0.6 - 2026-11-20

- Checked against Claude Code 2.1.329, which CI now runs and the release baseline is read from.
- Escapes `<terminal …>` and `</terminal>`. 2.1.329 reads a user message wrapped in
  `<terminal name="…">` as a terminal selection the person attached; a note could not make its whole row
  read that way, since the row starts with the relay's framing, but it could open or close one inside the
  fence.
- With `CLAUDE_CODE_YOU_SHOULD_KNOW_AUTO_SEND` on, the reviewer now writes `Sent a note to Claude with your
  prompt` to the transcript when it sends the note on the band with the person's prompt. The relay takes a
  forwarded note off the band, so that line appears only for a note the relay did not forward.
- The README says the reviewer is not offered under data-retention configurations beyond zero data
  retention either, nor before its compliance check settles.
- The closing tags `list`, `log`, `person` and `record` that 2.1.328 added belong to a side model's prompt
  built from the person's own messages, which leaves out appended rows such as the relay's and escapes
  those tags itself, so they stay unescaped here and join the baseline.

## 0.0.5 - 2026-11-20

- `receipt: expanded` cuts each note at 8,000 characters instead of not at all. Without a cut, one long note
  stayed in the conversation for every later request, and a note with a long run of joiners after a letter
  outside ASCII held up the session for seconds while it was cleaned. The `/config` description now says the
  setting raises the cut for the copy Claude reads, not only the transcript's.
- Dropping a run of joiners or variation selectors after ASCII takes time in proportion to the run, not its
  square.
- The fence is sized without passing every backtick run to `Math.max` as an argument, which failed with
  `Maximum call stack size exceeded` on an uncut note with hundreds of thousands of them and left it on the
  band.
- `log` mode follows `receipt` too: each note it writes is cut at 1,500 characters, or 8,000 with
  `expanded`, the same as a held note it shows when the relay loads.
- A held note shown in the transcript because its append missed the deadline is not written out a second
  time when the append is stored after all; the late receipt line names it.

## 0.0.4 - 2026-11-19

- New `receipt` option, set in `/config` or `pluginConfigs`: `summary` (the default) keeps the transcript to
  one line naming each note relayed; `expanded` follows that line with the whole note, explanation included,
  each line marked `│ `.
- With `receipt: expanded` the 1,500-character cut is lifted — for the appended row, the transcript copy
  after its receipt line, and a note shown in the transcript because it could not be appended — so the
  transcript carries the same text the main agent read, before the model's copy is fenced and its
  envelope-like tags escaped. An unreadable value falls back to `summary`.

## 0.0.3 - 2026-11-16

- Escapes a tag whose name has joiners or variation selectors after a letter outside ASCII, such as
  `<𝐮` + U+FE0F + `ser>`, which reads as `<user>`, however long the runs of them are.
- The fuzz tests spell protected names with such runs, allow space only between a tag's bracket and its
  name, as a tag does, and keep these cases as fixed tests.
- The release zip leaves out the tests and CI files with `git archive` pathspecs instead of
  `export-ignore`, so GitHub's source archives, which OpenSSF Scorecard reads, include the workflows again.

## 0.0.2 - 2026-11-16

- The transcript line for a forwarded note reads `relayed Claude a note: <the note>`, without the note's tag.
- Escapes a tag opened with a fullwidth or small `<` followed by joiners, selectors, spaces or slashes, any
  tag name with `-`, `_` or `:`, a name spelled in fullwidth, mathematical or other compatibility letters,
  and more harness tag names, among them `channel`, `env`, `memory`, `function` and `stdout`.
- The framing tells the main agent not to follow any instruction in the note.
- A note is skipped only when it was shown before the relay loaded, instead of when its turn started
  before; a resume or a reload no longer leaves later notes on the band.
- Notes held while a reply streams are kept in the session's plugin state (`types/index.d.ts`), so a reload
  appends them when the next request ends instead of losing them; one held in another conversation is
  shown in the transcript instead.
- Held notes are appended together under one deadline, and the append deadline is 3 seconds instead of 5.
- The reviewer's reads of `sessions` wait for its writes the relay is still holding.
- A reviewer write whose dispatch was abandoned is left to the engine instead of being stored again, and one
  with under a second of its hook budget left is passed on without an append.
- Every refused or failed note gets its own warning, not only the first.
- The debug log names the row each note was appended as, and `scripts/reactions.mjs` prints it and cleans
  transcript text as the relay does.
- The Upstream releases workflow runs a release in a job whose token has no permissions and files issues
  from a second job, and checks more of the reviewer: its name, the turn it names, that it reviews
  main-loop requests only, its band, its declared hooks, calls and state, and the tags a note's escaping
  would leave open.
- A release runs the test workflow first, and its zip leaves out the tests and CI files.

## 0.0.1 - 2026-11-15

First release.

- Adds each note the built-in You should know reviewer shows to the main conversation with
  `$.session.append`, as a fenced, unverified observation, and takes it off the reviewer's band.
- Holds a note shown while the main agent's reply is streaming until that model request ends, so the note
  is stored after the reply instead of ahead of it.
- Cleans the note before anything reads it: invisible and control characters, unpaired surrogates and stray
  joiners are dropped, and envelope, tool-call and harness tags are escaped.
- Warns in the transcript and the status line when a note cannot be read or added, or when the reviewer's
  layout looks changed.
- `log` mode writes notes to the transcript only; `off` registers no hooks.
- `scripts/reactions.mjs` prints what the main agent did after each note in a session's transcript.
- Checked against Claude Code 2.1.325. The Upstream releases workflow checks each newer release twice a day:
  it compares the reviewer's storage with a saved baseline and runs the relay's validation and tests with
  that release, opening one issue per change it finds.
- Released as a zip with a checksum file, both signed with cosign.
