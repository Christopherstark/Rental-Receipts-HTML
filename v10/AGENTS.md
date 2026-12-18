# AGENTS.md — Gallarzo LLC Rental Receipts

Standing instructions for any AI agent working on this project. Project state lives in `HANDOFF.md`.

## Start of every session
1. Read `HANDOFF.md` in full.
2. Skim the last few entries of `CHANGELOG.md`.
3. Read `README.md` for install steps, `DESIGN_SYSTEM.md` if the task touches the page design.
4. Then read the code. Cut long lines when viewing it (for example `cut -c1-250`): the logo and fonts are huge text blocks.

Do not ask the user to re-explain anything those files already cover.

## Stack & constraints
- Google Apps Script bound to a Google Sheet. One `.gs` file, no libraries, no build step.
- The user installs it by pasting the whole file, so always deliver the complete file.
- PDFs come from Google's HTML-to-PDF converter. Use inline styles and inline SVG; no outside images, fonts or scripts.
- The Apps Script project has other script files that share the same function names. Give new functions specific names.

## Conventions
- Dates MM/DD/YYYY, money `$1,234.56`.
- One page per receipt: US Letter, no margins.
- Rent roll columns are fixed by the `COL_` constants; tracker columns are found by header text.
- Bump the version and its notes at the top of the code when behavior changes.
- Explain things to the user briefly and in plain words.

## Commands
- Test: `node tests/run_tests.js`
- Test and write sample pages: `node tests/run_tests.js --html <folder>`

## Never
- Never edit or shorten the logo and font blocks.
- Never change the Drive folder link, folder names or file names without asking; reruns find old PDFs by name.
- Never write to the Google Sheet from this script.
- Never put real tenant data in tests or samples.
- Never leave two copies of the current code in the folder.

## End of every session
Run the tests, rewrite `HANDOFF.md`, append to `CHANGELOG.md`, update `PROJECT_STATE.json`, and return the updated code with all handoff files. Edit this file only if a rule changed.
