---
trigger: always_on
description: Consult the graphify knowledge graph at graphify-out/ for codebase and architecture questions.
---

## graphify

This project has a graphify knowledge graph at graphify-out/.

### When to use graphify vs direct file reads

Use **graphify** (lower token cost) when:
- The question spans multiple files or modules (e.g. "how does auth flow work?", "what calls this function?")
- You need to find relationships, callers, or dependencies — use `query_graph` or `shortest_path`
- You need to locate where a concept lives before reading it — use `get_node` or `query_graph`
- You'd otherwise grep or read several files to piece together context

Use **direct file reads** (lower token cost) when:
- You already know exactly which file and roughly which lines to edit
- The change is a simple single-file tweak (fix a bug, add a field, rename a variable)
- The file is small enough that reading it is cheaper than a graph round-trip

### Rules
- Always prefer the lower-token approach. graphify saves tokens on multi-file/architectural queries; direct reads save tokens for targeted single-file edits.
- Use `graphify query "<question>"` (CLI) or `query_graph` (MCP) for codebase/architecture questions.
- Use `graphify path "<A>" "<B>"` / `shortest_path` for relationships between two symbols.
- Use `graphify explain "<concept>"` / `get_node` for focused deep-dives on one node.
- If `graphify-out/wiki/index.md` exists, navigate it instead of reading raw files.
- Read `graphify-out/GRAPH_REPORT.md` only for broad architecture review when query/path/explain don't surface enough.
- After modifying code files in a session, run `graphify update .` to keep the graph current (AST-only, no API cost). Do this periodically during long sessions, not after every single edit.
