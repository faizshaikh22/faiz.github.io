+++
title = 'Keep the start fixed · LLM Prompt Caching'
navTitle = 'Keep the start fixed'
chapterNo = 'R1'
eyebrow = 'Part 2 · Rule 1'
part = 2
weight = 6
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/rule-1-fixed-start/'
description = 'Put the slowest-changing text at token 0, and see how four harnesses order theirs.'
+++

Part 1 reduced prompt caching to one physical constraint: keep the leading token IDs byte-identical, route repeats to the same worker, and stay inside the TTL window. Now let's inspect how four public open-source coding harnesses turn that physics into code, pinned to live commits.

OpenCode ([`anomalyco/opencode@6868da22c44a`](https://github.com/anomalyco/opencode/tree/6868da22c44a9aa29a697473ec65f40f8fbc77a1)) is the TypeScript harness behind our 81-turn trace. Codex ([`openai/codex@906c97adca78`](https://github.com/openai/codex/tree/906c97adca78d67e0e9852c7178a305131b94c8f)) is OpenAI's Rust CLI harness built around the Responses API. pi ([`earendil-works/pi@35690c6ded0c`](https://github.com/earendil-works/pi/tree/35690c6ded0c2f8bd5d53055694c794efd028dc0)) is a TypeScript coding agent and multi-provider AI SDK, and DSH ([`deepseek-ai/deepseek-harness@841f76d3c519`](https://github.com/deepseek-ai/deepseek-harness/tree/841f76d3c51966375ebed9b25512ebce4ac02079)) is DeepSeek's Cordis-based plugin agent runtime.

{{< fig n="R1.1" caption="Ordering from most stable to most volatile (shared prompt -> project context -> session history -> live tail) keeps 99.8% cached across turns. Putting a volatile clock or random ID at token 0 forces a full recompute." >}}
<svg viewBox="0 0 700 152" class="pc-svg" role="img" aria-label="Two-row shared-scale token bar comparing a volatile start on line 1 causing a full miss against a layered stable-to-volatile prefix keeping 91,904 tokens cached">
  <!-- Scale: x=120 to x=660 (540px = 92,047 tokens) -->
  <!-- Row 1: Volatile token on line 1 -->
  <text x="110" y="54" text-anchor="end" font-size="11.5" class="svg-miss-txt svg-bold">Volatile start</text>
  <rect x="120" y="34" width="16" height="30" rx="2" class="svg-miss-bar"/>
  <rect x="136" y="34" width="524" height="30" rx="2" class="svg-miss-box"/>
  <line x1="128" y1="34" x2="128" y2="20" class="svg-accent-stroke"/>
  <text x="128" y="15" font-size="10.5" class="svg-miss-txt svg-bold">live clock / dynamic cwd at tok 0</text>
  <text x="398" y="53" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">Entire 92,047-token prompt misses</text>

  <!-- Row 2: Layered stable -> volatile -->
  <text x="110" y="128" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Layered start</text>
  <rect x="120" y="108" width="90" height="30" rx="2" class="svg-cached"/><text x="165" y="127" text-anchor="middle" font-size="10.5" class="svg-ink">Base prompt</text>
  <rect x="212" y="108" width="94" height="30" rx="2" class="svg-cached"/><text x="259" y="127" text-anchor="middle" font-size="10.5" class="svg-ink">Project/user</text>
  <rect x="308" y="108" width="342" height="30" rx="2" class="svg-cached"/><text x="479" y="127" text-anchor="middle" font-size="10.5" class="svg-ink">Session history (cached)</text>
  <rect x="652" y="108" width="8" height="30" rx="1" class="svg-active"/>
  <line x1="656" y1="108" x2="656" y2="94" class="svg-line-ink"/>
  <text x="656" y="89" text-anchor="end" font-size="10.5" class="svg-ink svg-bold">+143 tail / time</text>

</svg>
{{< /fig >}}

### The rule

Put the slowest-changing text at token 0 and push every per-turn value—clocks, active branch names, temporary file lists—to the end of the message list. This follows straight from [Chapter 1](/posts/llm-prompt-caching/reading-a-prompt/) and [Chapter 3](/posts/llm-prompt-caching/prefix-caching/): chained block hashes mean one moving byte in the opening block flips every hash behind it.

### How the four harnesses handle it

**OpenCode** keeps its base harness prompt static with zero timestamps ([`packages/core/src/session/runner/prompt/system.txt#L1-L8`](https://github.com/anomalyco/opencode/blob/6868da22c44a9aa29a697473ec65f40f8fbc77a1/packages/core/src/session/runner/prompt/system.txt#L1-L8)) and instructs the model to treat appended `<system-update>` blocks as harness instructions instead of rewriting the opening block:

```text
You are an AI agent running in OpenCode, a coding agent harness.
# Harness
- `<system-update>` blocks are harness instructions, not user-authored content.
```

Line 5 (`<system-update>`) proves the pattern: mid-session instruction changes append into the conversation instead of mutating line 1.

**Codex** separates immutable base instructions from filesystem and workspace context ([`codex-rs/core/src/context/environment_context.rs#L17-L22`](https://github.com/openai/codex/blob/906c97adca78d67e0e9852c7178a305131b94c8f/codex-rs/core/src/context/environment_context.rs#L17-L22)) and ships later workspace changes as rendered update fragments (`codex-rs/core/src/context_manager/updates.rs`):

```rust
pub(crate) struct FileSystemContext {
    format: FileSystemFormat,
    workspace_roots: Vec<String>,
    permission_profile: FileSystemPermissionProfileContext,
}
```

Separating `FileSystemContext` from `BaseInstructions` keeps the shared opening prefix identical across turns and isolates workspace diffs to appended messages.

**pi** assembles ordered XML-tagged system sections (`preamble`, `tools`, `rules`, `docs`, `project_context`, `skills`, `cwd`) with no clock, then emits only changed sections via `diffSystemPromptSections` ([`packages/coding-agent/src/core/system-prompt.ts#L216-L228`](https://github.com/earendil-works/pi/blob/35690c6ded0c2f8bd5d53055694c794efd028dc0/packages/coding-agent/src/core/system-prompt.ts#L216-L228)):

```ts
export function diffSystemPromptSections(
	previous: Record<string, string | null>,
	current: SystemPromptSections,
): Record<string, string | null> | undefined {
	const patch: Record<string, string | null> = {};
	for (const [name, text] of Object.entries(current)) {
		if (previous[name] !== text) patch[name] = text;
	}
```

Line 222 (`if (previous[name] !== text) patch[name] = text`) computes a section-level delta rather than rebuilding the opening system prompt.

**DSH** tracks committed system sections in a session projection and appends section updates instead of resetting the head ([`packages/core/system-prompt/src/admission.ts#L109-L115`](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/system-prompt/src/admission.ts#L109-L115)), while moving clock readings out of the system prompt into an opt-in `time-context` plugin ([`packages/context/time-context/src/index.ts#L50-L55`](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/context/time-context/src/index.ts#L50-L55)):

```ts
export interface Config {
  /** Fallback display zone when the open turn has no unique browser zone. Omit to use the process zone. */
  timeZone?: string
  /** Minimum milliseconds between durable injections in one session. Defaults to 600000 (10 minutes); 0 injects at every eligible step. */
  refreshIntervalMs?: number
}
```

Appending durable time messages at most once every 10 minutes keeps line 1 fixed while still letting the model know what day it is.

{{< verdicts >}}
OpenCode | follows | Static `system.txt` with no clock; mid-session harness notices arrive as appended `<system-update>` blocks.
Codex | follows | Immutable `BaseInstructions` at the front; environment and permission changes append as diff fragments.
pi | follows | Ordered static sections with no timestamp; `diffSystemPromptSections` appends only changed tags.
DSH | follows | `assembleSystemAdmission` freezes committed sections; clock lives in opt-in appended `time-context` user messages.
{{< /verdicts >}}
