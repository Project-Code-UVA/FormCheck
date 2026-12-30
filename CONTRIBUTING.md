# Contributing

## Checks

Run these before opening a pull request. CI runs the same checks.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Lint warnings fail the check. Fix the cause where possible; if a rule must be
disabled, disable only that rule on that line and explain why.

## Commit messages

Use the Conventional Commits style so each commit's purpose is clear:

```text
type(scope): short summary
```

The scope is optional. Use a lowercase type and summary, write the summary as
an imperative, and leave off the period. Keep each commit focused on one
logical change.

Common types:

- `feat` — add or extend functionality
- `fix` — correct a bug
- `docs` — add or update documentation
- `test` — add or update tests
- `refactor` — restructure code without changing behavior
- `chore` — maintenance that does not fit another type
- `ci` — update continuous integration

Examples:

```text
feat: define provider-neutral analysis contracts
fix: handle missing pose results
docs: explain client-side architecture
test: cover analyzer result states
chore(deps): update development dependencies
```

Add a body when useful context does not fit in the summary, especially why the
change was made. For a breaking change, add `!` after the type or scope and
describe the impact in the body or a `BREAKING CHANGE:` footer.
