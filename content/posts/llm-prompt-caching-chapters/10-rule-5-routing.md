+++
title = 'Tell the provider where to route · LLM Prompt Caching'
navTitle = 'Tell the provider where to route'
chapterNo = 'R5'
eyebrow = 'Part 2 · Rule 5'
part = 2
weight = 10
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/rule-5-routing/'
description = 'Session keys, sticky routing, and breakpoints that point the provider at warm memory.'
+++

{{< fig n="R5.1" caption="Even a byte-identical 92,047-token prompt misses on Anthropic without cache_control breakpoints, and can bounce to a cold replica on multi-node fleets without a stable session cache key." >}}
<svg viewBox="0 0 700 154" class="pc-svg" role="img" aria-label="Two-row shared-scale bar comparing missing routing keys or breakpoints causing a cold hit against stable session routing keys and explicit breakpoints achieving a cache hit">
  <!-- Row 1: No routing key / no breakpoint -->
  <text x="122" y="54" text-anchor="end" font-size="11.5" class="svg-miss-txt svg-bold">No key / mark</text>
  <rect x="132" y="34" width="528" height="30" rx="2" class="svg-miss-box"/>
  <text x="396" y="53" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">Cold replica or uncached explicit API -> 0% hit</text>

  <!-- Row 2: Stable key + 4 breakpoints -->
  <text x="122" y="128" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Key + marks</text>
  <rect x="132" y="108" width="90" height="30" rx="2" class="svg-cached"/><text x="177" y="127" text-anchor="middle" font-size="10" class="svg-ink">Tools</text>
  <rect x="224" y="108" width="110" height="30" rx="2" class="svg-cached"/><text x="279" y="127" text-anchor="middle" font-size="10" class="svg-ink">System</text>
  <rect x="336" y="108" width="302" height="30" rx="2" class="svg-cached"/><text x="487" y="127" text-anchor="middle" font-size="10.5" class="svg-ink">History tail (routed to Server A)</text>
  <rect x="640" y="108" width="20" height="30" rx="2" class="svg-active"/>
  <!-- Breakpoint markers -->
  <line x1="222" y1="100" x2="222" y2="144" class="svg-line-ink"/>
  <line x1="334" y1="100" x2="334" y2="144" class="svg-line-ink"/>
  <line x1="638" y1="100" x2="638" y2="144" class="svg-line-ink"/>
  <text x="222" y="95" text-anchor="middle" font-size="9.5" class="svg-muted">BP1</text>
  <text x="334" y="95" text-anchor="middle" font-size="9.5" class="svg-muted">BP2</text>
  <text x="638" y="95" text-anchor="middle" font-size="9.5" class="svg-muted">BP3</text>

</svg>
{{< /fig >}}

### The rule

Give every provider the exact signal it uses to find your warm KV blocks: stable per-session `prompt_cache_key` or session headers on implicit fleets, and well-placed `cache_control` breakpoints (last tool, system boundary, and advancing conversation tail) on explicit APIs. For child subagents or forked sessions, inherit the parent's routing key so they land on the worker already holding the shared prefix.

### How the four harnesses handle it

**OpenCode** routes child sessions and forks onto the parent's affinity key ([`packages/core/src/session/affinity.ts#L6-L8`](https://github.com/anomalyco/opencode/blob/6868da22c44a9aa29a697473ec65f40f8fbc77a1/packages/core/src/session/affinity.ts#L6-L8)), and auto-places up to 4 explicit breakpoints (`tools`, first/last `system`, and `messages: { tail: 1 }`) while suppressing tail breakpoints on multi-provider gateways where Gemini reads only the last breakpoint ([`packages/ai/src/cache-policy.ts#L29-L36, #L56-L65`](https://github.com/anomalyco/opencode/blob/6868da22c44a9aa29a697473ec65f40f8fbc77a1/packages/ai/src/cache-policy.ts#L29-L65)):

```ts
/** The Session ID that groups model requests for provider cache routing:
 *  children share the parent's, forks the fork source's. */
export const get = (session: Pick<SessionSchema.Info, "id" | "parentID" | "fork">) =>
  session.parentID ?? session.fork?.sessionID ?? session.id
```

Line 8 (`session.parentID ?? session.fork?.sessionID ?? session.id`) ensures forked or subagent requests hit the parent's warm worker instead of starting cold elsewhere.

**Codex** pairs `prompt_cache_key` with persistent WebSocket sessions (`previous_response_id`) and a server-issued sticky-routing header (`x-codex-turn-state`) replayed on every request within a turn ([`codex-rs/core/src/client.rs#L174-L176, #L398-L406`](https://github.com/openai/codex/blob/906c97adca78d67e0e9852c7178a305131b94c8f/codex-rs/core/src/client.rs#L398-L406)):

```rust
/// Turn state for sticky routing.
/// Stored from the `x-codex-turn-state` response header and sent back on
/// all subsequent requests within the same turn to maintain sticky routing.
```

Replaying `x-codex-turn-state` pins retries and incremental tool-loop calls onto the exact backend instance holding the turn's KV blocks.

**pi** wires `sessionId` into both the JSON body (`prompt_cache_key`) and provider-specific routing headers (`session-id`, `x-client-request-id`, `x-session-id` in [`packages/ai/src/api/openai-responses.ts#L311-L320, #L364`](https://github.com/earendil-works/pi/blob/35690c6ded0c2f8bd5d53055694c794efd028dc0/packages/ai/src/api/openai-responses.ts#L311-L320)), alongside moving `cache_control` breakpoints on Anthropic (`anthropic-messages.ts#L93-L107`):

```ts
if (sessionId) {
	if (compat.sessionAffinityFormat === "openrouter") {
		headers["x-session-id"] = sessionId;
	} else {
		if (compat.sessionAffinityFormat === "openai") headers["session-id"] = sessionId;
		headers["x-client-request-id"] = sessionId;
	}
}
```

Switching header names per gateway (`x-session-id` vs `session-id`) keeps sticky routing working behind OpenRouter and direct OpenAI endpoints alike.

**DSH** emits `x-deepseek-harness-session-id`, `x-deepseek-harness-user-id`, and `x-deepseek-harness-compact: 1` on direct DeepSeek Messages calls ([`packages/llm/llm-deepseek/src/adapter.ts#L157-L161`](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/llm/llm-deepseek/src/adapter.ts#L155-L162)), and forwards `sessionId` and `cacheRetention` through `@earendil-works/pi-ai` on third-party providers (`packages/llm/llm-pi-ai/src/adapter.ts#L160, #L477`):

```ts
'x-deepseek-harness-user-id': this.dependencies.resolveUserId(),
...options.sessionId === undefined ? {} : { 'x-deepseek-harness-session-id': String(options.sessionId) },
...requestIdentity.purpose === 'compaction' ? { 'x-deepseek-harness-compact': '1' } : {},
```

Line 158 stamps every request in a session with the same session header, and line 161 tags compaction traffic separately without changing the prefix payload.

{{< verdicts >}}
OpenCode | follows | Parent/fork affinity routing (`affinity.ts`), `prompt_cache_key`, and gateway-aware 4-breakpoint auto placement (`cache-policy.ts`).
Codex | follows | Sends `prompt_cache_key`, replays `x-codex-turn-state` sticky routing, and reuses WebSocket `previous_response_id`.
pi | follows | Emits `prompt_cache_key`, gateway-specific session headers (`session-id` / `x-session-id`), and moving Anthropic breakpoints.
DSH | follows | Sends `x-deepseek-harness-session-id` directly on DeepSeek and forwards `sessionId` + breakpoints via `llm-pi-ai`.
{{< /verdicts >}}
