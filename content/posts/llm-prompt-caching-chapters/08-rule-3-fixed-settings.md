+++
title = 'Keep request settings fixed · LLM Prompt Caching'
navTitle = 'Keep request settings fixed'
chapterNo = 'R3'
eyebrow = 'Part 2 · Rule 3'
part = 2
weight = 8
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/rule-3-fixed-settings/'
description = 'Model, thinking mode, and side calls: settings that quietly start a new cache.'
+++

{{< fig n="R3.1" caption="Switching models or toggling thinking flags mid-session starts a brand-new KV cache namespace. Side calls like summaries or compaction only reuse the warm cache if they keep the same model and settings." >}}
<svg viewBox="0 0 700 152" class="pc-svg" role="img" aria-label="Two-row shared-scale bar comparing a mid-session model or thinking toggle causing a cold rebuild against keeping model and request settings fixed">
  <!-- Row 1: Settings / model change mid-run -->
  <text x="122" y="54" text-anchor="end" font-size="11.5" class="svg-miss-txt svg-bold">Change model</text>
  <rect x="132" y="34" width="528" height="30" rx="2" class="svg-miss-box"/>
  <text x="396" y="53" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">Different weights / thinking mode -> 0% cache hit</text>

  <!-- Row 2: Fixed settings across main & summary calls -->
  <text x="122" y="128" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Fixed settings</text>
  <rect x="132" y="108" width="510" height="30" rx="2" class="svg-cached"/>
  <text x="387" y="127" text-anchor="middle" font-size="11" class="svg-ink">Same model + thinking config -> 91,904 cached</text>
  <rect x="644" y="108" width="16" height="30" rx="2" class="svg-active"/>

</svg>
{{< /fig >}}

### The rule

Keep model ID, thinking mode, reasoning budget, and structured-output constraints constant across turns—and do not send a full-context side call (like a summary or classifier) under a different model expecting it to share the main session's cache. KV vectors are projected through a specific model's weight matrices (`W_K`, `W_V`), so Model B can never read Model A's KV blocks.

### How the four harnesses handle it

**OpenCode** freezes top-level reasoning effort on protocols that accept per-turn updates (`packages/ai/src/effort-updates.ts#L21-L26`) and explicitly refuses to launch background compaction after a model or variant switch until the new model has warmed its own cache ([`packages/core/src/session/compaction.ts#L393-L394`](https://github.com/anomalyco/opencode/blob/6868da22c44a9aa29a697473ec65f40f8fbc77a1/packages/core/src/session/compaction.ts#L393-L394)):

```ts
// After a model switch nothing is cached for the new model yet; wait until its first response has written it.
if (anchor.model.id !== context.model.ref.id || anchor.model.variant !== context.model.ref.variant) return
```

Line 394 shows OpenCode guarding against paying a cold write twice after a switch, though manual mid-session model switches or routes lacking native effort updates still reset the prefix.

**Codex** compares every cache-sensitive request parameter before allowing incremental WebSocket continuation ([`codex-rs/core/src/client.rs#L552-L563`](https://github.com/openai/codex/blob/906c97adca78d67e0e9852c7178a305131b94c8f/codex-rs/core/src/client.rs#L552-L563)):

```rust
} else if previous_include != current_include {
    "include_changed"
} else if previous_service_tier != current_service_tier {
    "service_tier_changed"
} else if previous_prompt_cache_key != current_prompt_cache_key {
    "prompt_cache_key_changed"
} else if previous_prompt_cache_options != current_prompt_cache_options {
    "prompt_cache_options_changed"
```

Logging exact mismatch reasons (`include_changed`, `service_tier_changed`, `prompt_cache_options_changed`) makes silent settings drift visible in telemetry.

**pi** hashes all cache-affecting top-level settings (`model`, `system`, `tools`, `thinking`, `output_config`, `tool_choice`, `betas`) inside `hashThreadPrefix` ([`packages/ai/src/api/anthropic-messages.ts#L322-L339`](https://github.com/earendil-works/pi/blob/35690c6ded0c2f8bd5d53055694c794efd028dc0/packages/ai/src/api/anthropic-messages.ts#L322-L339)) so continuation never drifts silently. On standalone compaction calls, however, `buildSummarizationContext` switches away from the session's active system prompt to `SUMMARIZATION_SYSTEM_PROMPT` (`compaction.ts#L684-L691`), running cold.

**DSH** captures an immutable per-step snapshot of provider profiles and models before the first `await` ([`packages/llm/llm-pi-ai/src/adapter.ts#L4-L14`](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/llm/llm-pi-ai/src/adapter.ts#L4-L14)), keeps compaction on the same model/system/tools prefix (`summarizer.ts#L76-L87`), and verifies per-assistant-turn prefix digests on Anthropic (`prefix-binding.ts#L91-L106`) so a config change never causes a rejected thinking replay:

```ts
let digest = chain(DIGEST_SEED, { systemPrompt: context.systemPrompt ?? null, tools: context.tools ?? null })
for (const [index, original] of context.messages.entries()) {
  if (message.role === 'assistant' && prefixDigests.get(message) !== digest && message.content.some(signed)) {
    message = withoutSignedThinking(message)
  }
  digest = chain(digest, message)
}
```

Line 98 (`prefixDigests.get(message) !== digest`) detects any prefix or setting mutation and strips only the invalidated signed thinking blocks.

{{< verdicts >}}
OpenCode | partly | Guards background compaction against model/variant drift and freezes effort where supported; manual switches and non-native routes still reset.
Codex | follows | Explicitly checks `reasoning`, `include`, `service_tier`, `prompt_cache_key`, and `prompt_cache_options` equality before continuation.
pi | partly | Hashes all top-level settings in `hashThreadPrefix` and uses mid-conversation effort betas; standalone compaction uses a separate prompt.
DSH | follows | Immutable per-step model snapshots, prefix-matched compaction calls, and SHA-256 `bindThinkingToPrefix` guard on Anthropic.
{{< /verdicts >}}
