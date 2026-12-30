---
name: commit
description: Use this skill whenever the user invokes /commit or asks to audit and commit repository changes. It performs a read-only repository and Git audit, prints the required file inventory and tool status, asks for explicit confirmation, then preserves the staged-file commit, separate CHANGELOG.md progression commit, and push workflow.
---

# Commit

Use this skill for `/commit`. It replaces the OpenCode-only commit skill while preserving the existing
staged-change, changelog, and push workflow.

## Safety rules

- The audit is read-only. Never modify, stage, commit, or push during the audit.
- Never display file contents, diffs, remote URLs, environment values, credentials, tokens,
  keylogger logs, or other secrets.
- Never run `git add`, `git commit`, `git push`, or destructive Git commands before explicit
  affirmative confirmation to `Commit these files?`
- Commit only files already staged by the user.
- Never force-push or rewrite history.
- Preserve `scripts/update_changelog.py`, the progression entry, and the separate changelog commit.
- If a staged diff may contain a secret, stop and warn the user without printing the secret.

## Step 1: Print the repository file inventory

Run a read-only recursive inventory of these top-level directories:

- `Source-Code/`
- `apk/`
- `assets/`
- `setup/`

Print every file path. Exclude `.dart_tool/`, `build/`, `.idea/`, `*.iml`, and
`android/local.properties`. Do not print file contents.

On Windows PowerShell, use an equivalent read-only command:

```powershell
$roots = 'Source-Code','apk','assets','setup'
Get-ChildItem -Path $roots -File -Recurse |
  Where-Object {
    $_.FullName -notmatch '\\(\\.dart_tool|build|\.idea)\\' -and
    $_.Name -notlike '*.iml' -and
    $_.FullName -notmatch '\\android\\local\.properties$'
  } |
  Select-Object -ExpandProperty FullName
```

## Step 2: Check required tools

Check each tool/configuration and report exactly `PASS` or `MISSING`:

- Flutter: `flutter --version`
- Git: `git --version`
- Python: `python --version`
- ADB: `adb version`
- OpenCode: `opencode --version`
- Copilot commit skill: `.github/skills/commit/SKILL.md`
- Copilot `/commit` prompt: `.github/prompts/commit.prompt.md`

Run only read-only checks. If a command is unavailable, report `MISSING`; do not install or
configure it.

## Step 3: Verify repository requirements

Verify, with `PASS` or `MISSING`:

- `setup/AGENTS.md`
- `setup/COMMIT_COMMAND.md`
- `opencode.json`
- `setup/keylogger/Windows/logs/.gitkeep`
- `scripts/update_changelog.py`
- `CHANGELOG.md`
- `.gitignore`
- The keylogger logs directory exists, without reading or printing any `.log` contents.

Check for unresolved merge conflict markers in the commit-related files, and report them as
issues if present.

## Step 4: Audit Git state

Run read-only Git checks:

- Current branch: `git branch --show-current`
- Branches/remotes: `git remote -v`, sanitized so no credentials or tokens are printed
- Staged files: `git diff --cached --name-only`
- Unstaged files: `git diff --name-only`
- Untracked files: `git ls-files --others --exclude-standard`
- Status summary: `git status --short`

Do not print raw diffs or remote URLs containing credentials.

## Step 5: Display the complete audit report

Present all of these sections:

1. Repository file inventory
2. Tool/configuration status
3. Required-file verification
4. Git branch and remote status
5. Staged, unstaged, and untracked files
6. Issues requiring attention
7. PASS/MISSING summary

The report must be complete and accurate. Never invent status or results.

## Step 6: Ask for confirmation

End the audit with exactly:

**Commit these files?**

Wait for explicit affirmative confirmation. If the user declines, asks to stop, or does not
confirm, make no changes and do not stage, commit, or push.

## Step 7: After confirmation

Only after explicit confirmation:

1. Re-run `git diff --cached --name-only`. If nothing is staged, stop and ask the user to stage
   files with `git add`; never stage files automatically.
2. Inspect staged metadata and the staged change summary. Never expose secrets.
3. Ask for the user's commit message and wait for the reply.
4. Commit only already-staged files with that message.
5. Resolve the previous commit and changelog hashes.
6. Generate a 3-4 line Progression Summary and 3-4 line Keylogger Report. The Keylogger Report
   must describe only whether a log exists or was inspected; never print or disclose log contents.
7. Prepend the progression entry to `CHANGELOG.md` using
   `scripts/update_changelog.py --from-git --summary ... --keylog-comparison ...`.
8. Commit `CHANGELOG.md` separately as
   `docs(changelog): record progression for <new_commit>`.
9. Push both commits to `origin`.
10. Report commit hashes, changelog hash, push status, and the added `CHANGELOG.md` section.

The helper script and changelog functionality are part of this skill and must remain
functional.
