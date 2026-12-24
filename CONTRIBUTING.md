# Contributing a fix

Use Node.js 22. No package installation is required. Run commands from the
repository root. Keep the original disks, saves and extracted code local.

## Start from the baseline

1. Start a branch with `git switch -c fix/<short-name> main` from a clean tree.
2. Record the symptom, expected rule, supported build and steps to reproduce.
   Use disposable copies in `work/`. Keep player names and save dumps out of reports.
3. Put reusable parsers and models in `src/`, command-line tools in `tools/`
   and format research in `docs/`. Put fix-specific material together.

For a fix named `example`, use this structure.

```text
patches/example/
  README.md              affected routines, evidence, limitations and verification
  patch-example.mjs      standalone patcher with --undo
  example-readme.txt     player instructions, compatibility and rollback
tests/patch-example.test.mjs
```

Confirm the target build and expected bytes before writing. Write to a new
folder by default, reject mixed or already-patched inputs and keep progress
on undo. An explicit in-place option must verify fresh backups before
changing any game files. Test failure recovery on disposable copies.
Document interactions with earlier patches. Add the fix to the root README.

## Test and review

- Run `node --test`. Tests using local disks should skip cleanly on a public
  checkout. Include synthetic tests that run without game files.
- With local media, run `node tools/inspect.mjs`. For p-code changes run
  `node tools/source.mjs extract` once and `node tools/source.mjs check`
  against an unedited tree. Compare every changed byte against the plan.
- Test the affected behavior in DOSBox. Check save, reload and undo. Note
  any scenarios still untested.
- Review `git diff --cached` before committing. Use `git diff main...HEAD`
  to review the complete change. Open one pull request per fix.

## Package for players

Run `./tools/package-patch.ps1 example 0.1` in PowerShell. This writes
`build/wiz1-example-v0.1.zip` from the two named player files only. Choose
a new version for a changed release. Verify the extracted patcher and
rollback on copies before sharing. Never distribute the playable folder.
