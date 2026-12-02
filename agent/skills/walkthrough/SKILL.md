---
name: walkthrough
description: Walk the user through the current topic, code, or change as an ordered tour of small stops, one section at a time.
disable-model-invocation: true
argument-hint: "What should I walk you through? Defaults to the current topic."
---

Walk the user through the subject as a tour: a **map** of the whole route first, then one **stop** per idea along a single **spine**. The user is here to understand and remember it, so each stop is small enough to hold in mind and deep enough to explain why the code is the way it is.

The subject is something that already exists in this conversation or repository: a change, a feature, a module, a decision, a concept the code uses. When the user asks to learn something across several sessions, point them to the [`teach`](../teach/SKILL.md) skill and stop.

Reply in the chat as markdown, and keep all progress in the conversation. Write an HTML page only when the user asks for one, and build it with the `html-communication` skill.

## 1. Read the subject

Read all of it before writing anything. For a change, that is every changed file plus the callers and types it touches. For a concept, read until you can name each idea it depends on.

## 2. Choose the spine

The spine is the one path the tour follows. Pick the first that fits. A subject that fits two rows, such as a feature that also moves code, takes the row for what the change is for, and the rest appears as `context` stops.

| Subject | Spine |
| --- | --- |
| API or request-driven feature | The request path: client, route, controller, database, then the response back up |
| Bug fix | Symptom, cause, fix, the test that proves it |
| Refactor that moves code | Each responsibility that moved, before then after |
| Concept | Dependency order, so each stop uses only ideas from earlier stops |
| Anything else, including cleanups and deletions | The order in which data or control moves at runtime |

## 3. Size it

List the stops, one idea each. A single tour is about seven stops or fewer that fit one readable reply at full depth: go to step 4. More stops than that, or stops too heavy to cover properly in one reply, make a curriculum: go to step 6.

## 4. Show the map

Open with the whole spine as a call tree, flow, or sequence diagram, one line per stop. Use the text and Mermaid forms in [`show-me`](../show-me/SKILL.md) for the map and for any stop a diagram makes clearer.

## 5. Walk the stops

Each stop has these four parts, in this order:

1. **What and why.** One or two sentences: what this piece does and why it exists.
2. **The code.** A real snippet from the repository, about 15 lines, headed by its `path:line`. Show a short function whole. For a small edit or a deletion, show the diff, since the removed lines are the point.
3. **The contract.** What goes in and what comes out at this stop: the schema, type, interface, or response shape, as a code block. A stop with no data shape, such as a docs or config change, gets one line on what it now guarantees.
4. **Handoff.** One line saying what this stop passes to the next. The last stop says where the result ends up.

Label any block you wrote yourself, code or contract, as pseudocode. When the subject is a past commit, cite lines as they were at that commit and say so once.

A stop about something that lives only in the conversation, such as a design decision, quotes the passage that settled it in place of the code and states the constraint it sets in place of the contract.

When the subject is a change, tag each stop `added`, `changed`, `removed`, or `context` so the user knows which stops to review.

Close the tour, or the section in a curriculum, with a recap of three to five lines that restates the spine in plain words, then one optional recall question the user can answer from memory, such as "Where does validation happen, and what comes back when it fails?" Then end the turn.

On the user's reply:

- An answer: confirm what is right, correct any gap by pointing at the stop that covers it, then end the turn.
- "next", or anything else that asks to move on: start the next section. After the last section the tour is over.
- "deeper on stop N": expand that stop only, with more code and the edge cases it handles, then end the turn.

## 6. Curriculum

Split the stops into sections of about seven, keeping the spine's order, so each section uses only what earlier sections taught. Show the curriculum first: a numbered list with one line per section and the files it covers.

Then teach section 1 with steps 4 and 5, with a map of that section only, and end the turn. Teach exactly one section per turn. Open each later section with a progress line such as "Section 2 of 6: the queue worker" and one sentence linking it to the section before.

The user sets the pace: they may skip a section, reorder, or stop early. After the last section, close with the full spine across all sections in under ten lines.
