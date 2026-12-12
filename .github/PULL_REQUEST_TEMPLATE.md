## Summary

<!-- Briefly describe what this PR changes and why. -->

## Related Issue

<!-- Closes #123 -->

## Tests & Checks Run

<!-- List the commands you ran to verify your changes (e.g. ./scripts/test.sh --unit, make check, make e2e). -->

- [ ] `./scripts/test.sh --unit`
- [ ] `make check`
- [ ] `make e2e` (if applicable)

## Checklist

- [ ] Changes are scoped and keep existing behavior intact unless intended.
- [ ] UI changes follow [`docs/design-system.md`](docs/design-system.md) (semantic tokens, hover/focus states, responsive & light/dark mode).
- [ ] If `frontend/components/help/help-content.{en,vi}.tsx` was modified, ran `python3 scripts/build_help_knowledge.py` and verified `python3 scripts/build_help_knowledge.py --check` passes.
- [ ] Database migrations (if any) have been reviewed for safety and reversibility.
- [ ] Documentation / changelog updated if applicable.
