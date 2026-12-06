+++
title = 'Only append · LLM Prompt Caching'
navTitle = 'Only append'
chapterNo = 'R4'
eyebrow = 'Part 2 · Rule 4'
part = 2
weight = 9
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/rule-4-only-append/'
description = 'Treat sent history as write-once, including hidden effort settings.'
+++

{{< fig n="R4.1" caption="Truncating or patching Turn 12 inside a 40-turn history preserves Turns 1–11 and invalidates Turns 12–40. Leaving history immutable and appending notices keeps all 40 turns cached." >}}
<svg viewBox="0 0 700 152" class="pc-svg" role="img" aria-label="Two-row shared-scale bar comparing in-place editing of an earlier tool output invalidating the rest of the conversation against strictly appending updates">
  <!-- Row 1: In-place edit around Turn 12 (~30% in) -->
  <text x="115" y="54" text-anchor="end" font-size="11.5" class="svg-miss-txt svg-bold">In-place edit</text>
  <rect x="125" y="34" width="160" height="30" rx="2" class="svg-cached"/><text x="205" y="53" text-anchor="middle" font-size="10.5" class="svg-ink">Turns 1–11 (hit)</text>
  <rect x="287" y="34" width="14" height="30" rx="1" class="svg-miss-bar"/>
  <rect x="301" y="34" width="359" height="30" rx="2" class="svg-miss-box"/><text x="480" y="53" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">Turns 12–40 invalidated (70% miss)</text>
  <line x1="294" y1="34" x2="294" y2="20" class="svg-accent-stroke"/>
  <text x="294" y="15" text-anchor="middle" font-size="10.5" class="svg-miss-txt">pruned old tool output or image</text>

  <!-- Row 2: Append only -->
  <text x="115" y="128" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Append only</text>
  <rect x="125" y="108" width="515" height="30" rx="2" class="svg-cached"/><text x="382" y="127" text-anchor="middle" font-size="11" class="svg-ink">Turns 1–40 untouched (100% prefix hit)</text>
  <rect x="642" y="108" width="18" height="30" rx="2" class="svg-active"/>
  <line x1="651" y1="108" x2="651" y2="94" class="svg-line-ink"/>
  <text x="651" y="89" text-anchor="end" font-size="10.5" class="svg-ink svg-bold">+new turn</text>

</svg>
{{< /fig >}}

### The rule

Treat everything already sent to the model as write-once. Deleting an ephemeral reminder from Turn 18, trimming an old tool output in place, or removing an earlier screenshot breaks the prefix at that exact turn and forces the server to re-prefill every turn after it.

### Settings are part of the prompt

Most developers forget that API fields like `reasoning.effort` do not sit off to the side in a separate metadata pipe—providers compile them straight into hidden control tokens near the **start** of the prompt. Toggle effort from `medium` to `high` on Turn 40, and the server rewrites those hidden opening tokens, turning a 92,000-token warm cache into a 0% miss. Newer protocols fix this by keeping the top-level effort frozen and appending a per-turn configuration-update item at the tail.

{{< fig n="R4.2" caption="Top: changing top-level reasoning.effort rewrites hidden control tokens near token 0, causing a full miss. Bottom: leaving top-level effort frozen and appending a configuration_update item preserves all 91,904 cached tokens." >}}
<svg viewBox="0 0 700 160" class="pc-svg" role="img" aria-label="Two-row effort-change bar diagram comparing top-level effort mutation rewriting hidden opening tokens against appending a per-turn configuration update at the end">
  <!-- Row 1: Top-level effort change -->
  <text x="124" y="54" text-anchor="end" font-size="11.5" class="svg-miss-txt svg-bold">Top-level edit</text>
  <rect x="134" y="34" width="68" height="30" rx="2" class="svg-miss-solid"/><text x="168" y="53" text-anchor="middle" font-size="10" class="svg-miss-txt svg-bold">effort=hi</text>
  <rect x="204" y="34" width="456" height="30" rx="2" class="svg-miss-box"/><text x="432" y="53" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">System + Tools + 91,904 history -> FULL MISS</text>
  <line x1="168" y1="34" x2="168" y2="20" class="svg-accent-stroke"/>
  <text x="168" y="15" text-anchor="start" font-size="10.5" class="svg-miss-txt">hidden control tokens rewritten at start</text>

  <!-- Row 2: Appended config update -->
  <text x="124" y="132" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Tail update</text>
  <rect x="134" y="112" width="68" height="30" rx="2" class="svg-cached"/><text x="168" y="131" text-anchor="middle" font-size="10" class="svg-ink">effort=med</text>
  <rect x="204" y="112" width="382" height="30" rx="2" class="svg-cached"/><text x="395" y="131" text-anchor="middle" font-size="11" class="svg-ink">System + Tools + 91,904 history (HIT)</text>
  <rect x="588" y="112" width="72" height="30" rx="2" class="svg-active"/><text x="624" y="131" text-anchor="middle" font-size="10" class="svg-ink svg-bold">cfg: hi</text>
  <line x1="624" y1="112" x2="624" y2="96" class="svg-line-ink"/>
  <text x="624" y="91" text-anchor="end" font-size="10.5" class="svg-ink svg-bold">appended configuration_update</text>

</svg>
{{< /fig >}}

### How the four harnesses handle it

**OpenCode** keeps top-level effort frozen and appends `Message.effort(...)` markers that lower to OpenAI `configuration_update` items ([`packages/ai/src/effort-updates.ts#L1-L2, #L21-L25`](https://github.com/anomalyco/opencode/blob/6868da22c44a9aa29a697473ec65f40f8fbc77a1/packages/ai/src/effort-updates.ts#L1-L26)):

```ts
// Changing the top-level reasoning effort invalidates the provider prompt cache.
export const resolveEffortUpdates = (request: LLMRequest, current: string | undefined) => {
  const updates = request.messages.flatMap((message) => effortUpdate(message) ?? [])
  if (updates.length === 0) return { request, effort: current }
  if (updates.at(-1)?.effort !== current) return { request: stripEffortUpdates(request), effort: current }
  return { request, effort: updates[0]?.previous }
}
```

Line 25 (`effort: updates[0]?.previous`) keeps the opening request effort pinned to the original value while later markers shift effort inline. One deliberate exception exists: `boundImages` ([`packages/core/src/session/model-request.ts#L51-L54, #L248-L252`](https://github.com/anomalyco/opencode/blob/6868da22c44a9aa29a697473ec65f40f8fbc77a1/packages/core/src/session/model-request.ts#L244-L252)) replaces older images in place with a text stub once total image payload crosses 25 MiB, breaking the prefix from that image forward.

**Codex** keeps retained history strictly append-only ([`codex-rs/core/src/context_manager/history.rs#L140-L141`](https://github.com/openai/codex/blob/906c97adca78d67e0e9852c7178a305131b94c8f/codex-rs/core/src/context_manager/history.rs#L140-L142)) and appends contextual world-state updates without mutating prior turns:

```rust
/// File IDs rejected by Responses. Retained history stays append-only; only
/// request projections omit these references.
rejected_audio_file_ids: Arc<BTreeSet<String>>,
```

Separating the append-only transcript from request-time projection keeps ordinary turns monotonically growing.

**pi** appends system-section diffs (`diffSystemPromptSections`), inline tool updates, and mid-conversation effort changes (`MID_CONVERSATION_OUTPUT_CONFIG_BETA`, [`packages/ai/src/api/anthropic-messages.ts#L211, #L1290-L1292`](https://github.com/earendil-works/pi/blob/35690c6ded0c2f8bd5d53055694c794efd028dc0/packages/ai/src/api/anthropic-messages.ts#L1289-L1295)):

```ts
if (model.compat?.supportsMidConvoEffort === true) {
	features.push(MID_CONVERSATION_OUTPUT_CONFIG_BETA, THINKING_BINDING_CONTROLS_BETA);
}
if (nativeToolChanges) features.push(INLINE_TOOLS_BETA);
```

Lines 1290–1293 activate Anthropic's native mid-conversation effort and inline-tool betas so neither setting change rewrites the opening prompt.

**DSH** uses append-only system updates (`systemPromptUpdate === 'in-history'` in [`packages/llm/llm-deepseek/src/serialize.ts#L65, #L111-L115`](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/llm/llm-deepseek/src/serialize.ts#L110-L116)). However, its optional `ToolResultPruner` replaces oversized historical tool results in place ([`packages/compaction/compaction-tool-result-pruner/src/index.ts#L165-L171`](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/compaction/compaction-tool-result-pruner/src/index.ts#L165-L171)):

```ts
const replacement = session.append('tool/result', {
  ...event.data,
  message,
}, {
  surfaceOp: { op: 'replace', startSeq: seq, endSeq: seq },
  sourceEventSeqs: [seq],
})
```

Line 169 (`op: 'replace'`) shrinks context without an LLM call, at the cost of rewriting the surface prefix from the oldest pruned tool output forward (a trade-off DSH explicitly handles in `prefix-binding.ts#L5-L7`).

{{< verdicts >}}
OpenCode | partly | Appends `configuration_update` effort markers; `boundImages` mutates old image blocks in place past 25 MiB.
Codex | follows | Append-only retained history (`history.rs`); world-state and environment changes append as new fragments.
pi | follows | Strictly append-only transcript with section diffs, inline tools, and `MID_CONVERSATION_OUTPUT_CONFIG_BETA`.
DSH | partly | In-history system/time/tool updates are append-only; optional `ToolResultPruner` replaces old tool outputs in place.
{{< /verdicts >}}
