---
name: scrutinize
description: "Audit a change, a plan, or an existing feature for over-engineering, and say whether a smaller design does the same job, up to scrapping it and redoing it. Read-only: it suggests, it edits nothing. Use for 'scrutinize this', 'is this over-engineered', 'is there a simpler way to build this', 'too many tables', or 'should we redo this'."
---

# Scrutinize

Answer one question: **could a smaller design do the same job?** Every table,
file, option and branch must earn its place by serving something the user
required. Report a verdict of keep, trim or redo. Edit nothing.

Work already done counts for nothing. Judge the design as if no code existed
yet. A redo is a normal verdict.

When the work under audit was written in this same session, run these steps in
a fresh subagent given only the request and the code. The author defends its
own design. A subagent handed this skill is that fresh agent and runs the steps
itself.

## 1. List what was required

Scrutinize what the user names: a diff, branch or PR, a plan document, or a
feature or folder. Nothing named: the uncommitted changes, or the last commit
if there are none.

Find the request behind it: the user's message, the ticket, the PR body, the
plan's goal. Write each required behavior as one line, with where it was asked
for. Find the expected load in the repo (README, deploy config): one person
running a script, or many users at once.

Done when every required behavior is listed and sourced. If no request can be
found, say so and infer the list from what callers actually use.

## 2. Count what was built

Count the moving parts the work adds or, for an existing feature, owns: tables
and columns, files, services and processes, state files, processes spawned per
run, dependencies, config options and
flags, abstractions (interfaces, base classes, factories, wrappers), background
jobs, lines. For a plan, count what it proposes.

Map each part to a required behavior from step 1. A part that maps to none is a
candidate.

## 3. Find what already existed

Search the repo for what could have carried the job: an existing table that
already holds this kind of data, a helper or component, a pattern used by a
neighbouring feature, a standard-library, framework or database feature, an
installed dependency. Read the schema and the nearest similar feature in full.

Done when each new table, service and abstraction has an answer to "what in the
repo is closest to this, and why was it not enough?" "Nothing close exists" is
an answer once you have searched.

## 4. Design the smallest version

Knowing this repo and the list from step 1, design what you would build today.
Reuse first, then one new thing, then more. Name it concretely: which existing
table gains which column, which one new table, which files, which functions.

Check the design against every required behavior. One it cannot serve stays in
the report as a cost. If your design is no smaller than what exists, the
verdict is keep.

## 5. Look for

- **Data model:** new tables where an existing table plus a column, or one new
  table, holds the same facts. A join table for one-to-one data. Polymorphism
  for a single type. State stored twice.
- **Abstraction:** an interface with one implementation, a factory with one
  product, a wrapper that only passes calls through, a layer added for a second
  case that does not exist.
- **Flexibility nobody asked for:** options, plugin points, feature flags,
  generic versions of a single case.
- **Unreachable handling:** branches for states a constraint, a type, or the
  only caller rules out. Retries around local calls. Data validated again after
  it was validated upstream.
- **Infrastructure:** a queue, cache, service or scheduled job where a function
  call or a query does the job.
- **Scale that is not coming:** batching, sharding, caching or concurrency
  control for load the repo shows no sign of.
- **Line level:** dead code, unused exports and parameters, near-copies that
  must change together, a dependency doing what a few lines do.

## 6. Prove each finding

Every finding cites its proof with `file:line`. No proof, no finding.

- "Never happens" needs the reason it cannot: the constraint, the type, the
  only caller, the upstream validation, the stated load. "Unlikely" is a
  guess. Report a guess only under its own heading, labeled as one.
- "Unused" needs a search of every caller, including tests, config and
  dynamic lookups. A branch or entry reached through data the user edits
  (config, agent files) is proven unused only when the repo's history shows the
  data that reached it was removed. Otherwise it is a guess.
- A second check stacked on a security check is still a security check.
- "Reuse X" needs X read in full, and the gap between X and the need stated.

Keep, and leave out of the findings: validation at trust boundaries, error
handling that prevents data loss, security checks, accessibility, and anything
the user explicitly asked for. Smaller means fewer concepts to hold, so a
design that is shorter but harder to read is not a finding.

## 7. Verdict and report

- **Keep:** the design is already about the size of the job, and the proven
  extras are under about 5% of its lines. A clean result is a valid result.
  Give the verdict, the designs you considered and why each lost, then any
  small trims as findings. Skip the before and after table.
- **Trim:** the shape is right, and more than about 5% of it is extra.
- **Redo:** the smaller design removes a whole concept (a table, a service, a
  layer) and still serves every required behavior.

Report in this order:

1. Verdict and one sentence of why, then a grade from 0 to 100 for how well the
   size of the solution fits the job.
2. For a redo, the smaller design from step 4, and what it reuses.
3. A before and after table: tables, files, dependencies, config options,
   lines. Mark estimates as estimates.
4. **What you would lose:** for the redo and for each removed edge case, the
   behavior or safety that goes away, and when that would start to matter.
5. Findings, ranked by how much removing each one saves. Each has the
   `file:line`, the proof, and the smaller alternative.
6. Guesses, if any.
7. Noticed in passing: a bug you ran into while reading, one line each. The
   audit is about size, so this list stays short and unranked.
8. What you did not read.

Example finding: "`roles`, `permissions`, `role_permissions`, `user_roles`,
`role_audit`, `role_scopes` (migrations/0042.sql:1-88) serve three fixed roles
(spec.md:12). `users.role` already exists (schema.sql:31) and one new
`role_permissions` table covers the rest. Lost: per-user permission overrides,
which nothing in the spec asks for."
