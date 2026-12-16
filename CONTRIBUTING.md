# Contributing

Issues and pull requests are welcome. For security problems, follow [SECURITY.md](SECURITY.md) instead of
opening an issue. Coding agents should also read [AGENTS.md](AGENTS.md) for the repository layout,
working commands and boundaries. Usage questions belong in [SUPPORT.md](SUPPORT.md).

## Making a change

1. Fork the repository and create a branch named for the change, such as `fix/held-note-on-abort`.
2. Run the plugin from your clone with `claude --plugin-dir .`; see [Developing](README.md#developing).
3. Add or update tests in `tests/` for any change in behaviour, then run:

   ```sh
   claude plugin validate --strict .
   claude plugin test .
   ```

   A change to `hooks/note.ts`, `scripts/reviewer-facts.mjs` or the release check also runs the Node tests,
   with Node 24 or later:

   ```sh
   npm ci --prefix tests
   node --test tests/note.fuzz.js tests/reviewer-facts.test.mjs tests/upstream-check.test.mjs tests/reactions.test.mjs
   ```

4. A change to how notes are read, held or appended also needs a check in a live session where the You should
   know reviewer runs; say in the pull request what you saw. The test kit cannot show these, so check the
   ones the change touches:

   - a note shown while Claude runs a tool (a long `sleep` will do): its row must not come between the tool
     call and its result, the next request must go through, and the note leaves the band;
   - a note shown while a subagent runs: the same, with the row outside the subagent's own transcript and
     not between the call that started the subagent and its reply;
   - a note held while a reply streams, then `/reload-plugins` before the reply ends: the note is appended
     when the next request ends, or shown in the transcript with `mode: log`.

   `node scripts/reactions.mjs <session id>` lists the rows the relay appended, and the debug log
   (`claude --debug`) names each one's uuid.
5. Update `README.md` and `CHANGELOG.md` when behaviour or options change.

## Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/): a short subject such as
`fix: hold notes shown while a reply streams`, and a body that explains what changed and why. Pull requests are
squash-merged, so the pull request title becomes the commit subject on `main`.

## Compatibility

The relay reads the reviewer's private storage, checked against the Claude Code release in
`.github/reviewer-facts.json`. The Upstream releases workflow compares each newer release with that file and
opens an issue when something the relay relies on differs, and another, `Claude Code <version> needs a live
relay check`, for each release whose build carries its hooks modules compiled (see Release checks in the
README).

A change that moves to a newer release updates, together:

1. the Claude Code version in `.github/ci/package.json` and its lockfile:
   `npm install --prefix .github/ci @anthropic-ai/claude-code@<version>`;
2. the baseline, from that release's Linux and Windows builds. The reviewer's facts are the same in both,
   but `unescapedClosingTags` is not: each platform's build bundles its own native code and prompts, so
   each lists closing tags the other lacks. The baseline holds the union, and the script refuses builds
   that disagree on any other fact. Unpack both builds outside the repository, then pass both:

   ```sh
   npm pack @anthropic-ai/claude-code-linux-x64@<version> @anthropic-ai/claude-code-win32-x64@<version> --pack-destination <dir>
   # extract each tarball into its own folder under <dir>, then:
   node scripts/reviewer-facts.mjs <dir>/linux/package/claude <dir>/win32/package/claude.exe --release <version> > .github/reviewer-facts.json
   ```

   Each build must then compare equal on its own:
   `node scripts/reviewer-facts.mjs <build> --baseline .github/reviewer-facts.json` exits 0;
3. the tests' stand-in reviewer, if the layout changed, and the release named in the README.

From 2.1.339 a build carries its hooks modules compiled, without their source, so its baseline holds only
`moduleSource: false`, the relied-on names the build lacks and the closing tags. The reviewer's layout then
has to be checked on the release itself, as [Checking a release in a live
session](#checking-a-release-in-a-live-session) describes, before the checked release moves to it.

The ubuntu test job compares the baseline with the pinned Linux build, so a baseline that does not match it
fails. A tag that only one platform's build closes is still listed, so the comparison passes on either.

GitHub turns off scheduled workflows in a public repository after 60 days without activity and emails the
owner before it does; re-enable Upstream releases from the Actions tab if that happens.

## Checking a release in a live session

A build that carries its hooks modules compiled shows the release check only the names the relay reads and
the closing tags, not how the reviewer stores a note or whether the relay still delivers it. Check each such
release in a real interactive session, on an account where the You should know reviewer runs (see Before you
install in the README):

1. Install the release (`npm install -g @anthropic-ai/claude-code@<version>`) and confirm it with
   `claude --version`.
2. Disable any installed copy of heads-up-relay, then start a session from your clone in a project of your
   own: `claude --plugin-dir <clone> --debug`. Its debug log (`~/.claude/debug/<session id>.txt`) must list
   `hooks module cc-plugin-you-should-know@builtin loaded`; if it does not, the reviewer is not running in
   this session and nothing below can pass.
3. Record the store's key names and current counters before the task. Do not copy note text or
   change the store. Give Claude a task that takes several tool calls, such as reading through a few files and making a small
   change, and keep going until the reviewer shows a note. It checks a turn only now and then, so this can
   take a few tasks. Run `/relay-status json` before and after the task. Reads and writes alone
   show activity. If `observed` stays at zero, record the build as unverified. Use the default summary
   receipt for the check below.
4. The check passes when all of these hold:
   - the transcript has the relay's receipt, `heads-up-relay: relayed Claude a note: …`, for that note;
   - there is no `heads-up-relay` warning in the transcript, and the status line does not say
     `heads-up-relay: notes not forwarded, see transcript`;
   - the note reached the next request: the session's transcript
     (`~/.claude/projects/<project>/<session id>.jsonl`) has a row from `heads-up-relay` holding the note
     under `You should know side-agent observation (unverified).`, and asked what that observation said,
     Claude quotes it;
   - compare the keys of `~/.claude/plugins/store/cc-plugin-you-should-know_builtin-*.json` before
     and after. Investigate any write outside `KNOWN_KEYS`, even when delivery succeeded. Record
     pre-existing keys separately because other builds can share this file. Check this session's
     `sessions` entry for `offeredTurn`, `tag` and no remaining `view`. Confirm the note was appended
     to `seen` and account for any later offers from other sessions.
   - where request records are available locally, match the framed observation in the next main
     request before asking Claude to quote it. Ask without providing the note or allowing tool use.
     Never publish transcript or debug excerpts.
5. Check off the verified version on the live compatibility checklist or close its older per-release
   issue. Never include the note or conversation text. If verification failed, leave the box unchecked
   and follow [Making a change](#making-a-change).
