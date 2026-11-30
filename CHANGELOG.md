# Changelog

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
