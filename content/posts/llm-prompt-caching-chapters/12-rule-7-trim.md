+++
title = 'Trim without changing the start · LLM Prompt Caching'
navTitle = 'Trim without changing the start'
chapterNo = 'R7'
eyebrow = 'Part 2 · Rule 7'
part = 2
weight = 12
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/rule-7-trim/'
description = 'Compaction that summarizes from the warm cache and keeps the opening bytes intact.'
+++

{{< fig n="R7.1" caption="A compaction call has two caching moments: the summary request itself (which hits the 92k warm cache only if it appends onto the active prefix) and the turns after compaction (which keep tools + system cached only if the preamble stays byte-identical)." >}}
<svg viewBox="0 0 700 180" class="pc-svg" role="img" aria-label="Three-row shared-scale diagram showing a cold standalone compaction call, a prefix-reusing compaction call that appends the summary directive at the tail, and the post-compaction turn reusing the fixed tools and system preamble">
  <!-- Row 1: Cold standalone compaction -->
  <text x="128" y="48" text-anchor="end" font-size="11" class="svg-miss-txt svg-bold">Cold summary</text>
  <rect x="138" y="28" width="90" height="28" rx="2" class="svg-miss-solid"/><text x="183" y="46" text-anchor="middle" font-size="10" class="svg-miss-txt svg-bold">New sys</text>
  <rect x="230" y="28" width="430" height="28" rx="2" class="svg-miss-box"/><text x="445" y="46" text-anchor="middle" font-size="10.5" class="svg-miss-txt svg-bold">Serialized history misses entire 92k cache</text>

  <!-- Row 2: Prefix-reusing compaction -->
  <text x="128" y="102" text-anchor="end" font-size="11" class="svg-ink svg-bold">Warm summary</text>
  <rect x="138" y="82" width="120" height="28" rx="2" class="svg-cached"/><text x="198" y="100" text-anchor="middle" font-size="10" class="svg-ink">Tools + Sys</text>
  <rect x="260" y="82" width="328" height="28" rx="2" class="svg-cached"/><text x="424" y="100" text-anchor="middle" font-size="10.5" class="svg-ink">Exact active history (CACHE HIT)</text>
  <rect x="590" y="82" width="70" height="28" rx="2" class="svg-active"/><text x="625" y="100" text-anchor="middle" font-size="9.5" class="svg-ink svg-bold">+compact</text>

  <!-- Row 3: Next turn after compaction -->
  <text x="128" y="156" text-anchor="end" font-size="11" class="svg-ink svg-bold">Next turn</text>
  <rect x="138" y="136" width="120" height="28" rx="2" class="svg-cached"/><text x="198" y="154" text-anchor="middle" font-size="10" class="svg-ink svg-bold">Tools + Sys</text>
  <rect x="260" y="136" width="124" height="28" rx="2" class="svg-active"/><text x="322" y="154" text-anchor="middle" font-size="10" class="svg-ink svg-bold">&lt;summary&gt; + tail</text>
  <text x="398" y="154" font-size="10.5" class="svg-ink">Preamble stays cached; context shrinks</text>

</svg>
{{< /fig >}}

### The rule

When a conversation approaches the context ceiling and must compact, protect both sides of the boundary. First, run the summarization call as an extension of the active prefix (same tools, same system prompt, same history, with the summarization prompt appended as the final user message) so summarizing 200,000 tokens reads from cache instead of paying a cold write. Second, keep the post-compaction preamble byte-identical so the next turn reuses the cached tools and system prompt immediately.

### How the four harnesses handle it

**OpenCode** precomputes compaction summaries in the background *before* the ceiling hits, reading from the live warm cache, holds the summary without swapping it in early, and skips precomputation if the cache TTL has already elapsed ([`packages/core/src/session/compaction.ts#L346-L350, #L397-L398`](https://github.com/anomalyco/opencode/blob/6868da22c44a9aa29a697473ec65f40f8fbc77a1/packages/core/src/session/compaction.ts#L345-L403)):

```ts
// Once the context is within `PRECOMPUTE_LEAD` of the ceiling, summarizes everything before the latest response
// in the background. That is the prefix the provider just processed, so the summary request reads it from the
// prompt cache. The summary is held, not applied: swapping it in now would rewrite the prefix.
const age = (yield* Clock.currentTimeMillis) - DateTime.toEpochMillis(anchor.time.created)
if (age > cacheLifetime(context.model.cache?.ttl) - CACHE_MARGIN) return
```

Line 398 prevents paying a double cold write when a user returns after a long break right near the compaction threshold.

**Codex** cleanly re-attaches the exact initial preamble above the compacted history in `assemble_compaction_history` ([`codex-rs/core/src/compact.rs#L108-L122`](https://github.com/openai/codex/blob/906c97adca78d67e0e9852c7178a305131b94c8f/codex-rs/core/src/compact.rs#L108-L122)) and supports OpenAI's server-side remote compaction (`compact_remote_v2.rs`). On local fallback compaction, however, building `Prompt { input: turn_input, base_instructions, ..Default::default() }` ([`compact.rs#L335-L341`](https://github.com/openai/codex/blob/906c97adca78d67e0e9852c7178a305131b94c8f/codex-rs/core/src/compact.rs#L335-L341)) leaves `tools` empty, which misses the tool-prefixed cache on the local summary call.

**pi** replays `SystemMessage.sections` identically after compaction (`packages/coding-agent/src/core/compaction/compaction.ts#L100-L101`), preserving the post-compaction preamble. The summary request itself, though, uses a separate `SUMMARIZATION_SYSTEM_PROMPT` ([`compaction.ts#L684-L691`](https://github.com/earendil-works/pi/blob/35690c6ded0c2f8bd5d53055694c794efd028dc0/packages/coding-agent/src/core/compaction/compaction.ts#L684-L691)):

```ts
function buildSummarizationContext(promptText: string): TranscriptContext {
	return normalizeContext({
		systemPrompt: SUMMARIZATION_SYSTEM_PROMPT,
		messages: [{ role: "user", content: [{ type: "text", text: promptText }], timestamp: Date.now() }],
	});
}
```

Line 686 replaces the session's system prompt and tools with `SUMMARIZATION_SYSTEM_PROMPT`, forcing the summary pass to run cold.

**DSH** explicitly builds its compaction request to hit the live prefix cache ([`packages/compaction/compaction-basic/src/summarizer.ts#L28-L34, #L155-L160`](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/compaction/compaction-basic/src/summarizer.ts#L28-L34)):

```ts
/**
 * The summarization directive, delivered as the FINAL user message after the
 * replayed conversation rather than as a distinct summarizer system prompt.
 * Keeping the conversation's own system prompt, tools, and message prefix in
 * front of it makes the auxiliary call a genuine prefix of the last routed
 * request, so the provider's KV cache is reused instead of invalidated.
 */
```

Replaying `input.tools` and the exact conversation prefix verbatim before appending `COMPACTION_INSTRUCTION` lets the compaction call read from cache, and `projection.ts#L41-L43` rebuilds the clean system head above `<compacted-summary>` on the turn that follows.

{{< verdicts >}}
OpenCode | follows | Precomputes summary on the warm active prefix, skips if TTL expired, and holds swap until compaction is due.
Codex | partly | Preserves post-compaction preamble (`assemble_compaction_history`) and supports remote compaction; local fallback omits `tools`.
pi | partly | Keeps post-compaction `SystemMessage.sections` identical; `buildSummarizationContext` summarizes cold under a separate system prompt.
DSH | follows | Replays exact system prompt, tools, and messages with `COMPACTION_INSTRUCTION` appended at the end, then restores clean head.
{{< /verdicts >}}
