# Changelog

All notable changes to this project will be documented here.

## [0.8.0] - 2026-12-07

### Added

- Left dashboard now displays the currently mounted DSH Session binding.
- Right Coach tab remains tied to the same Session and shares its next-action controls.
- A clear “current conversation” badge reduces ambiguity when multiple conversations are open.

## [0.7.0] - 2026-12-07

### Added

- Landscape two-column Coach dashboard on wide screens.
- Compact two-column teaching stages and Gate grid for faster progress scanning.
- More usable evidence form layout at desktop widths.

## [0.6.1] - 2026-12-07

### Added

- Always-visible ✦ trigger beside the current conversation header to open the Coach Session tab.

## [0.6.0] - 2026-12-07

### Added

- Automatic Session Coach dashboard in the right sidebar.
- Next-step, overall progress, Gate score, reviewer, and evolution actions aligned to the current task.
- Compact side-panel layout for working beside the conversation.

## [0.5.0] - 2026-12-07

### Added

- Session-aligned AI Coach tab for the DSH right sidebar.
- “在对话旁打开” action to open Coach beside the current conversation.
- Existing composer bridge remains available for direct prompt dispatch.

## [0.4.1] - 2026-12-07

### Fixed

- Composer bridge supports both DSH `setDraft` and `insertText` APIs.
- Queued prompts flush when the session composer mounts, including hidden-composer layouts.

## [0.4.0] - 2026-12-07

### Added

- Session-scoped DSH conversation composer bridge.
- Coach/learner/reviewer/arena prompt buttons can submit directly into the active conversation.
- Prompts queue when the composer is not mounted and flush when the conversation opens.

## [0.3.0] - 2026-12-07

### Added

- `coach_prompt_pack` host tool for copy-paste coach, learner, independent reviewer, and evolution arena prompts.
- UI actions to copy role-specific prompts directly from a task.
- Clearer practical next-step guidance for running a task across separate AI conversations.

## [0.2.2] - 2026-12-07

### Added

- Honest task completion status in the UI.
- Step-by-step stage progression and cited Gate evidence entry.
- Demo reset no longer deletes real tasks.

## [0.2.1] - 2026-12-07

### Fixed

- Hardened Gate review against missing or invalid statuses, forged evidence, edited contracts, and conflicting duplicates.
- Added contract integrity hashes and reproducible negative-case verification.

## [0.1.0] - 2026-02-16

### Added

- Multi-agent evolution arena with bounded generations, stronger-model judging, tail elimination, survivor mutation, deterministic fallback, and retained evolution history.
- Hardened Gate review: exact IDs, contract integrity hashes, explicit invalid status, evidence references, and duplicate/conflict detection.
- Added reproducible behavioral verification for negative and anti-forgery cases.

### Added

- AI Agent Coach DSH sidebar workspace.
- Seven engineering teaching categories.
- Coach, Autopilot, and Exam modes.
- `coach_task_contract` host tool.
- `coach_gate_review` independent evidence review tool.
- `/coach` command and bundled `ai-engineering-coach` Skill.
- MIT license and public npm/DSH package metadata.
