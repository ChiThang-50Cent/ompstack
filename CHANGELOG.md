# Changelog

## Unreleased

### Changed

- Distribute through GitHub only. `package.json` is now `private`, so it cannot be published to npm by mistake. The `ompstack` package on npm stays at the unmaintained 0.2.1.

## 0.5.0

### Changed

- Sync every shipped pstack skill and `comment-sicko` to pstack 0.15.49. Upstream shortened `how`, `why`, `architect`, `interrogate`, `technical-writing`, `unslop`, and most principles, and rewrote the `babysit`, `multi-phase-plan`, `opening-a-pr`, and `autopilot-stack` playbooks. `how` now runs one explainer, `why` reads the record without subagents, and `architect` hands large designs to `arena`.
- Map 0.15.49's new Cursor concepts in the adapter: the `worker.md` kickoff line, Cursor Projects, `/setup-pstack` budgets as `modelRoles` thinking suffixes, two-seat panels for the three default runners, and other-vendor reviewers as panel seats.
- Narrow agent roles to 0.15.49's role lines: `poteto-judgment` covers judgment and prose, `pstack-worker` covers swarm workers, verification, and trivial edits, and `pstack-judge` is the `how` explainer.
- Tell the adapter how to give parallel workers their own worktrees when OMP task isolation is off, since `isolated: true` exists only while `task.isolation.enabled` is on.

### Added

- Ship `in-your-own-words`, which `interrogate` now uses to state the intent.
- Ship `blast-radius`, `correct`, `create-verification-skill`, and `maintain-verification-skill` from pstack 0.15.49. A generated `verify-<app>` skill goes in the project's `.omp/skills/`, and `maintain-verification-skill`'s source readers run as `pstack-worker`.
- Add `bun run upstream-report <checkout> [ref]` for maintainers. It lists upstream changes since the `UPSTREAM` baseline without writing anything.

### Removed

- Remove the `orchestrate` playbook and the `orch` and `check-plan` helpers, which upstream deleted.

## 0.3.1

### Fixed

- Quote the `pstack-panel-a` and `pstack-panel-b` descriptions so their frontmatter parses as strict YAML. OMP had loaded them only by repairing the unquoted `: `.

### Added

- Add `bun run check` for maintainers. It checks that shipped skills, agents, and rules have strict-YAML frontmatter, and that skill, playbook, agent, and bundled-file references in the forms pstack uses (`the **name** skill`, `skill://`, `/skill:`, `` `/name` ``, `subagent_type`, relative links, `playbooks/` and `references/` paths, and poteto-mode's Playbooks and Principles indexes) resolve to this package or to a row in the adapter's mapping tables.

## 0.3.0

### Added

- Add a read-only advisor skill for cross-model consultation before substantial implementation. It prefers the `advisor` model role, then checks `slow` and `task` for a different model family.
- Reuse the advisor session for follow-up questions when available. Prompt-cache reuse depends on the provider and is not guaranteed.

### Removed

- Remove the brainstorm skill, its reviewer agents, and its automatic routing.

### Known limitation

- If OMP does not expose the advisor's actual resolved model identity, the skill reports that cross-family consultation is unverified.
