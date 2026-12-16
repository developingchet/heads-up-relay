# A note during a review

![The relay shows one transcript line about a 50% coupon test. Claude continues the same turn and suggests checking 25% off.](../note-relayed.gif)

This 23-second illustration assumes an [eligible interactive session](../../README.md#before-you-install)
with the built-in **You should know** reviewer enabled. The note and conversation are fictional.
The plugin test kit checked the receipt and the unverified context using this example.
[Separate live checks](../../README.md#verified-delivery-on-windows) confirmed that Claude received
and could quote real reviewer notes. The animation uses a fictional example to keep those notes private.
The animation skips intervening work. A short review might produce no note at all.

| Time | What happens |
| --- | --- |
| 0–5 s | A person asks Claude to review checkout and its tests. |
| 5–9 s | Work continues in the same turn. The built-in reviewer independently decides whether to offer a note. |
| 9–15 s | The transcript shows `heads-up-relay: relayed Claude a note: The only coupon test uses 50% off.` The successfully relayed note stays off the reviewer's band. |
| 15–23 s | Claude can weigh the observation on its next request. In this example it explains why a 50% discount can hide a bug and suggests checking 25% off. |

## What the receipt means

With the default [options](../../README.md#options), `mode` is `append` and `receipt` is `summary`.
The person sees one line. [Claude receives the note](../../README.md#what-the-main-agent-gets)
as a quoted, unverified observation. Relay does not submit a prompt or start a model call.

Claude decides whether to investigate. The receipt confirms delivery and cannot establish why
Claude took a later action. An idle session waits for the next prompt. The optional `expanded`
receipt also shows the reviewer's explanation.
