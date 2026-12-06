+++
title = 'Keep the cache warm when it pays · LLM Prompt Caching'
navTitle = 'Keep the cache warm when it pays'
chapterNo = 'R6'
eyebrow = 'Part 2 · Rule 6'
part = 2
weight = 11
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/rule-6-keep-warm/'
description = 'When a keep-alive ping pays for itself, and when it burns money.'
+++

{{< fig n="R6.1" caption="Remember Turn 41 of our OpenCode trace: one idle pause past TTL forced all 92,655 tokens to run cold (34.6% of all misses in the 81-turn session). A small keep-alive ping or extended TTL avoids that cliff—when expected savings exceed the ping cost." >}}
<svg viewBox="0 0 700 152" class="pc-svg" role="img" aria-label="Two-row shared-scale bar comparing an idle TTL expiry costing a full 92,655-token cold rebuild against a cheap 1-token keep-alive refresh or extended TTL preserving the cache">
  <!-- Row 1: Idle past TTL -->
  <text x="122" y="54" text-anchor="end" font-size="11.5" class="svg-miss-txt svg-bold">TTL expires</text>
  <rect x="132" y="34" width="528" height="30" rx="2" class="svg-miss-box"/>
  <text x="396" y="53" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">Turn 41 misses completely: 92,655 × 1.0x (or 1.25x write)</text>

  <!-- Row 2: Warm ping or extended TTL -->
  <text x="122" y="128" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Kept warm</text>
  <rect x="132" y="108" width="504" height="30" rx="2" class="svg-cached"/>
  <text x="384" y="127" text-anchor="middle" font-size="11" class="svg-ink">91,904 cached read (0.1x) — ping resets TTL at 90%</text>
  <rect x="638" y="108" width="22" height="30" rx="2" class="svg-active"/>
  <line x1="649" y1="108" x2="649" y2="94" class="svg-line-ink"/>
  <text x="649" y="89" text-anchor="end" font-size="10.5" class="svg-ink">1-tok ping / new tail</text>

</svg>
{{< /fig >}}

### The rule

Every cache refresh costs a cache read (`0.1×` of the prompt plus 1 output token), and every extended TTL charges a higher upfront write (`2.0×`–`2.5×`). Only warm or extend a cache when the expected math is positive: `P(continue) × (miss_cost − hit_cost) > warm_cost`. For a human reviewing a long diff over 8 minutes on a 5-minute TTL, one ping saves roughly 10× its cost. For an overnight 13-hour gap like Turn 41, warming all night would lose money.

### How the four harnesses handle it

**OpenCode** exposes extended TTL options per model (`openAIRequestTTL` in [`packages/ai/src/protocols/utils/cache.ts#L40-L44`](https://github.com/anomalyco/opencode/blob/6868da22c44a9aa29a697473ec65f40f8fbc77a1/packages/ai/src/protocols/utils/cache.ts#L40-L44), plus Anthropic `ttl: "1h"`) and checks whether the TTL has already expired before launching background compaction (`compaction.ts#L397-L398`), but runs no active idle keep-alive loop:

```ts
export const openAIRequestTTL = (ttl: CacheTTL | undefined) => {
  if (ttl === undefined) return {}
  if (ttl === "24h") return { prompt_cache_retention: ttl }
  return { prompt_cache_options: { ttl } }
}
```

Lines 42–43 route legacy `"24h"` retention to `prompt_cache_retention` and newer lifetimes (`"30m"`, `"12h"`) to `prompt_cache_options.ttl`.

**Codex** threads `prompt_cache_ttl` through turn requests and compaction (`compact.rs#L338`) and runs a best-effort WebSocket prewarm (`response.create` with `generate=false`, [`codex-rs/core/src/client.rs#L17-L21`](https://github.com/openai/codex/blob/906c97adca78d67e0e9852c7178a305131b94c8f/codex-rs/core/src/client.rs#L17-L21)) right before the first stream of a turn, without an idle between-turn keep-alive timer.

**pi** is the only harness of the four with a dedicated economic cache-warming engine ([`packages/ai/src/cache-warming.ts#L46-L49, #L83-L97`](https://github.com/earendil-works/pi/blob/35690c6ded0c2f8bd5d53055694c794efd028dc0/packages/ai/src/cache-warming.ts#L46-L97)) scheduled by `apps/p2/plugins/cache-warming/warmer.ts`:

```ts
export function getCacheWarmingDelayMs(ttlMs: number): number | undefined {
	if (ttlMs <= 10_000) return undefined;
	return Math.max(1, Math.floor(Math.min(ttlMs * 0.9, ttlMs - 10_000)));
}
// ... inside evaluateCacheWarming():
const continuationProbability = phase === "idle" ? CACHE_WARMING_IDLE_CONTINUATION_PROBABILITY : 1;
const expectedSavings = continuationProbability * missCost - warmCost;
```

Line 97 checks `expectedSavings >= $0.05` (with `0.15` idle continuation probability, capped at 30 minutes idle / 60 minutes while streaming) before sending a `maxTokens: 1` replay—and `isCacheWarmingReplayable` (`#L69-L72`) skips older budget-thinking Claude models where `maxTokens: 1` would alter `budget_tokens` and break the very cache it tried to warm.

**DSH** passes `profile.cacheRetention` through its `llm-pi-ai` adapter ([`packages/llm/llm-pi-ai/src/adapter.ts#L160`](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/llm/llm-pi-ai/src/adapter.ts#L160)) and relies on DeepSeek's automatic disk-backed KV cache on native routes (`llm-deepseek`), with no background keep-alive warmer.

{{< verdicts >}}
OpenCode | partly | Configurable `1h`/`30m`/`12h`/`24h` TTLs and TTL-aware compaction guard; no idle keep-alive pings.
Codex | partly | Supports `prompt_cache_ttl` and pre-turn WebSocket prewarm (`generate=false`); no idle keep-alive loop.
pi | follows | Full `evaluateCacheWarming` expected-value gate (`maxTokens: 1` at 90% TTL, 30m idle cap) plus `"long"` retention.
DSH | partly | Forwards `profile.cacheRetention` on `llm-pi-ai` routes and relies on DeepSeek's automatic cache; no idle warmer.
{{< /verdicts >}}
