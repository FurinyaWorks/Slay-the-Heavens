## What & why
<!-- One paragraph: the change and the problem it solves. Link the task. -->

## Type of change
- [ ] fix (PATCH)   - [ ] feat (MINOR)   - [ ] breaking (MAJOR)
- [ ] chore / docs / refactor / test / ci (no release)

## Target version / base branch
Target version: v2.0.0 / post-v2.0.0 / experiment (select one)
Branch closeout owner (Agent / takeover coordinator): [name or session]
Supersedes / inherits: none
Expected exit: DELIVERED_VERIFIED / SUPERSEDED / FROZEN / DISCARDED (select one; pending is not Done)
<!-- On actual closeout, post a single CLOSEOUT receipt in this PR or existing Backlog task (fixed HEAD SHA, evidence, successor, remote deletion/retention). Record delivery after the candidate is merged and the applicable acceptance is complete. -->
- [ ] v2.0.0 recovery, defect or stabilization → `develop` (source based on latest develop)
- [ ] future feature or non-release docs → `develop` (source based on develop)
- [ ] release cut or production hotfix → `master` (then sync back to develop)
- [ ] frozen experiment / HOLD (normally no merge PR)
<!-- Confirm actual base matches selected target, and record closeout/successor when closing without merge. See docs/BRANCH_LIFECYCLE.md. -->

## PR dependencies
Depends-on: none
<!-- List external prerequisites that must merge first. For coordinated integration, record each source PR, fixed SHA and conflict resolution, then verify and review the combined candidate. -->

## Backlog closeout
Backlog: none
<!-- List every changed task: TASK-1=done, TASK-2=verify, TASK-3=continue,
TASK-4=superseded:TASK-3. done requires all AC already evidenced and checked;
verify keeps started work In Progress with open acceptance; superseded preserves history and its successor.
Use recorded for cleanup/status updates already committed; it validates without mutating the task again.
Apply associated Backlog updates via CLI after verifying the actual merge.
Use none only when this PR has no task updates. -->

## Integration slice
<!-- Describe the independently verified behavior, the next dependent slice if any, and the
flag owner/removal condition if applicable. For over-budget production that cannot reasonably be split, use
Slice-exception: atomic | why it must land together | verification command or evidence
Other valid reasons: mechanical, generated, tests. The independent reviewer verifies the reason and evidence. -->

<!-- For a key architecture change, link its REASONS spec and any ADR, state the
verified invariants, and link current behavior, negative-control and fitness
evidence. Confirm that spec, decision, tests and Backlog reflect the same change. -->

## How to test
1.

## Checklist
- [ ] Production fits 400 added/deleted lines and 10 files, or includes a reviewed exception
- [ ] Tests added/updated and passing locally
- [ ] No secrets/PII in diff
- [ ] Breaking changes documented + migration notes
- [ ] Backlog task status updated
- [ ] One independent slice, or a scoped coordinated integration with frozen sources; external dependencies have landed
- [ ] After merge, compare the exact PR head before deleting its branch/worktree; retain dirty files, independent commits and unique evidence

## Screenshots / logs

<!-- Record full PR HEAD, target BASE, candidate tree, sandbox, commands and results, and independent review findings. Record missing required verification as BLOCKED and inapplicable checks as N/A. For platform claims, link the exact candidate receipt, official-client evidence, and actual review scope. -->
