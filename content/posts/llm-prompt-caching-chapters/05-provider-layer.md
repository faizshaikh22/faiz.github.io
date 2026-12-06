+++
title = 'The provider layer · LLM Prompt Caching'
navTitle = 'The provider layer'
chapterNo = '05'
eyebrow = 'Part 1 · Chapter 05'
part = 1
weight = 5
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/provider-layer/'
description = 'Cache controls, lifetimes, prices, and usage fields across Anthropic, OpenAI, Gemini, and DeepSeek.'
+++

{{< fig n="5.1" caption="Harnesses send an ordered payload plus optional cache hints or routing keys. The provider matches against its KV store and reports cached, written, and uncached token counts in the response usage block." >}}
<svg viewBox="0 0 700 185" class="pc-svg" role="img" aria-label="Flow diagram from API request payload with cache hints through provider prefix matcher and KV store to usage counters in the response">
  <defs>
    <marker id="m-ch5-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-ink"/>
    </marker>
  </defs>

  <!-- Request box -->
  <rect x="16" y="20" width="210" height="145" rx="4" class="svg-surface"/>
  <text x="30" y="40" font-size="11.5" class="svg-ink svg-bold">REQUEST PAYLOAD</text>
  <rect x="30" y="50" width="182" height="22" rx="2" class="svg-cached"/><text x="121" y="65" text-anchor="middle" font-size="10.5" class="svg-ink">tools + system</text>
  <rect x="30" y="76" width="182" height="22" rx="2" class="svg-cached"/><text x="121" y="91" text-anchor="middle" font-size="10.5" class="svg-ink">messages[0..k]</text>
  <rect x="30" y="102" width="182" height="22" rx="2" class="svg-active"/><text x="121" y="117" text-anchor="middle" font-size="10.5" class="svg-ink">cache_control / key</text>
  <text x="30" y="148" font-size="10" class="svg-muted">optional TTL &amp; routing hint</text>

  <line x1="226" y1="92" x2="258" y2="92" class="svg-line-ink" marker-end="url(#m-ch5-ink)"/>

  <!-- Provider box -->
  <rect x="262" y="20" width="174" height="145" rx="4" class="svg-surface"/>
  <text x="349" y="40" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">PROVIDER FLEET</text>
  <rect x="276" y="54" width="146" height="38" rx="3" class="svg-cached"/>
  <text x="349" y="71" text-anchor="middle" font-size="10.5" class="svg-ink">Route by key /</text>
  <text x="349" y="85" text-anchor="middle" font-size="10.5" class="svg-ink">prefix hash</text>
  <rect x="276" y="104" width="146" height="44" rx="3" class="svg-active"/>
  <text x="349" y="123" text-anchor="middle" font-size="10.5" class="svg-ink svg-bold">Match KV blocks</text>
  <text x="349" y="138" text-anchor="middle" font-size="10" class="svg-muted">prefill unmatched tail</text>

  <line x1="436" y1="92" x2="468" y2="92" class="svg-line-ink" marker-end="url(#m-ch5-ink)"/>

  <!-- Usage box -->
  <rect x="472" y="20" width="212" height="145" rx="4" class="svg-surface"/>
  <text x="486" y="40" font-size="11.5" class="svg-ink svg-bold">RESPONSE USAGE</text>
  <text x="486" y="66" font-size="10.5" class="svg-ink">cache_read   (0.02–0.1x)</text>
  <text x="486" y="92" font-size="10.5" class="svg-ink">cache_write  (1.0–2.5x)</text>
  <text x="486" y="118" font-size="10.5" class="svg-ink">uncached_in  (1.0x)</text>
  <text x="486" y="146" font-size="10.5" class="svg-muted">output + reasoning</text>
</svg>
{{< /fig >}}

### Two ways to turn caching on

Providers expose caching in two styles. **Implicit (automatic) caching**—used by OpenAI, DeepSeek, and newer Gemini models—hashes incoming prompts automatically once they cross a minimum token length. You send normal requests and collect the discount whenever prefixes align.

**Explicit caching** asks you to mark where to cut. Anthropic lets you attach up to four `cache_control: {"type": "ephemeral"}` breakpoints directly inside `tools`, `system`, and `messages`. Gemini also supports explicit named cache resources created up front and referenced by ID, billed per million tokens per hour of storage.

### How long an entry lives

Lifetimes vary sharply across providers, and every timer resets when a request hits. Anthropic holds prefixes for **5 minutes** by default (`1.25×` write), or **1 hour** when you request `ttl: "1h"` (`2.0×` write). OpenAI keeps short in-memory entries for 5 to 10 minutes idle on older models, and offers configurable **`30m`** default and **`12h`** extended TTLs via `prompt_cache_options.ttl` on GPT-5.6+ (alongside `prompt_cache_retention: "24h"` on eligible earlier models).

Google's Gemini API manages implicit caches best-effort with no storage fee, while explicit named caches hold for a caller-chosen TTL (default 1 hour, billed per million tokens per hour). DeepSeek manages disk-backed retention automatically over hours to days with no TTL parameter and no storage fee.

### What a cached token costs

Reading from cache is always cheap—between **2%** and **10%** of base input price across modern flagship APIs. The surprise is the **write multiplier**: Anthropic and OpenAI's extended TTL tiers charge more than `1.0×` the first time you write a prefix, so a one-shot prompt with a 1-hour breakpoint actually costs *more* than not caching at all.

{{< fig n="5.2" caption="Every provider cuts cache reads to 0.02x–0.10x. Extended TTL tiers (Anthropic 1h at 2.0x, OpenAI 12h at 2.5x) charge upfront write premiums that only pay off if the prefix gets reused multiple times." >}}
<svg viewBox="0 0 700 250" class="pc-svg" role="img" aria-label="Grouped relative price bar chart comparing cache write and cache read multipliers against 1.00x base input across Anthropic, OpenAI, Gemini API, and DeepSeek">
  <!-- Scale: 0.0x to 2.75x mapped x=165 to x=625 (460px -> 167.27 px per 1.0x) -->
  <!-- 1.0x baseline at x=332.3 -->
  <line x1="165" y1="30" x2="165" y2="215" class="svg-line"/>
  <line x1="332.3" y1="30" x2="332.3" y2="215" class="svg-line-dashed"/>
  <line x1="499.5" y1="30" x2="499.5" y2="215" class="svg-grid"/>
  <text x="332.3" y="22" text-anchor="middle" font-size="10.5" class="svg-ink svg-bold">1.00x base input</text>

  <!-- Legend -->
  <rect x="440" y="8" width="11" height="11" rx="2" class="svg-active"/>
  <text x="456" y="17" font-size="10.5" class="svg-ink">Write</text>
  <rect x="506" y="8" width="11" height="11" rx="2" class="svg-alt"/>
  <text x="522" y="17" font-size="10.5" class="svg-ink">Long TTL write</text>
  <rect x="625" y="8" width="11" height="11" rx="2" class="svg-cached"/>
  <text x="641" y="17" font-size="10.5" class="svg-ink">Read</text>

  <!-- Anthropic: 5m write 1.25x (209.1), 1h write 2.00x (334.5), read 0.10x (16.7) -->
  <text x="155" y="62" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Anthropic</text>
  <rect x="165" y="38" width="209.1" height="13" rx="2" class="svg-active"/><text x="382" y="49" font-size="10" class="svg-ink">1.25x (5m)</text>
  <rect x="165" y="54" width="334.5" height="13" rx="2" class="svg-alt"/><text x="507" y="65" font-size="10" class="svg-ink">2.00x (1h)</text>
  <rect x="165" y="70" width="16.7" height="13" rx="2" class="svg-cached"/><text x="190" y="81" font-size="10" class="svg-ink">0.10x read</text>

  <!-- OpenAI: 30m write 1.25x (209.1), 12h write 2.50x (418.2), read 0.10x (16.7) -->
  <text x="155" y="114" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">OpenAI (5.6+)</text>
  <rect x="165" y="92" width="209.1" height="13" rx="2" class="svg-active"/><text x="382" y="103" font-size="10" class="svg-ink">1.25x (30m)</text>
  <rect x="165" y="108" width="418.2" height="13" rx="2" class="svg-alt"/><text x="591" y="119" font-size="10" class="svg-ink">2.50x (12h)</text>
  <rect x="165" y="124" width="16.7" height="13" rx="2" class="svg-cached"/><text x="190" y="135" font-size="10" class="svg-ink">0.05–0.10x read</text>

  <!-- Gemini API: implicit write 1.00x (167.3), read 0.05-0.10x (16.7) -->
  <text x="155" y="164" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Gemini API</text>
  <rect x="165" y="148" width="167.3" height="13" rx="2" class="svg-active"/><text x="340" y="159" font-size="10" class="svg-ink">1.00x write (implicit)</text>
  <rect x="165" y="164" width="16.7" height="13" rx="2" class="svg-cached"/><text x="190" y="175" font-size="10" class="svg-ink">0.05–0.10x read</text>

  <!-- DeepSeek: write 1.00x (167.3), read 0.02x (5px visual min) -->
  <text x="155" y="205" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">DeepSeek</text>
  <rect x="165" y="188" width="167.3" height="13" rx="2" class="svg-active"/><text x="340" y="199" font-size="10" class="svg-ink">1.00x write (auto)</text>
  <rect x="165" y="204" width="5" height="13" rx="1" class="svg-cached"/><text x="178" y="215" font-size="10" class="svg-ink">0.02–0.03x read</text>

  <!-- Axis labels -->
  <text x="165" y="238" text-anchor="middle" font-size="10.5" class="svg-muted">0.0x</text>
  <text x="332.3" y="238" text-anchor="middle" font-size="10.5" class="svg-muted">1.0x</text>
  <text x="499.5" y="238" text-anchor="middle" font-size="10.5" class="svg-muted">2.0x</text>
  <text x="583.2" y="238" text-anchor="middle" font-size="10.5" class="svg-muted">2.5x</text>
</svg>
{{< /fig >}}

### The provider rules Part 2 builds on

Every harness decision in Part 2 reacts to one of the cells in this table (verified against current provider docs):

| Provider | Activation | Min tokens | TTL | Write / Read vs. 1× input | Usage fields |
|---|---|---|---|---|---|
| **Anthropic** | Explicit (`cache_control`, up to 4) | 512 (newer) / 1,024+ | 5m or 1h | `1.25×` (5m), `2.0×` (1h) / `0.10×` | `cache_creation_input_tokens`, `cache_read_input_tokens`, `input_tokens` |
| **OpenAI** | Implicit (+ `prompt_cache_key`) | 1,024 (128-tok steps) | 30m or 12h (5.6+) | `1.0–1.25×` (short), `2.5×` (12h) / `0.05–0.10×` | `prompt_tokens_details.cached_tokens` (or `input_tokens_details`) |
| **Gemini API** | Implicit or explicit resource | 2,048–4,096 (implicit) | Best-effort / custom | `1.0×` (+ storage if explicit) / `0.05–0.10×` | `cachedContentTokenCount`, `promptTokenCount` |
| **DeepSeek** | Implicit (automatic) | 64–128 tok blocks | Auto (hours–days) | `1.0×` / `0.02×` (Flash) – `0.033×` (Pro) | `prompt_cache_hit_tokens`, `prompt_cache_miss_tokens` |

Notice a subtle accounting trap hidden in the right-hand column. On Anthropic, `input_tokens` counts **only** the uncached tail after the last breakpoint, so total prompt size is `input_tokens + cache_creation_input_tokens + cache_read_input_tokens`. On OpenAI and DeepSeek, `prompt_tokens` already *includes* cached tokens. Mixing those formulas up produces bogus hit rates.

### What happens to thinking

Reasoning models add a twist to multi-turn tool loops. Between your tool call and the tool result, the model emits hidden reasoning blocks: Anthropic returns signed `thinking` blocks, OpenAI's stateless Responses API (`store: false`) returns opaque `reasoning` items with {{< term "encrypted_content" "Without include: ['reasoning.encrypted_content'], replaying a bare rs_ reasoning ID under store: false fails with HTTP 400 or 404 because the server retains no state." >}}, and Gemini returns thought signatures.

During an active tool loop, the harness must replay those exact thinking items verbatim alongside the tool calls; dropping or altering them either fails validation or breaks the prefix match. Even trickier, Anthropic can cryptographically bind signed thinking blocks to the prefix under which they were generated—if compaction rewrites earlier messages, replaying stale signed thinking causes a hard API rejection unless the harness strips signatures whose prefix digest changed. And changing thinking configuration (`budget_tokens`, effort, or toggling thinking on and off) alters hidden prompt scaffolding, invalidating the cache behind it.

{{< question q=`You have a 50,000-token prefix on Anthropic. Should you choose the 5-minute TTL (<code>1.25×</code> write) or the 1-hour TTL (<code>2.0×</code> write) if your user pauses for 12 minutes once during a session and then sends 5 quick turns?` >}}The <strong>1-hour TTL</strong> wins. With 5-minute TTL, the 12-minute gap forces a second cold write: <code>2 × 1.25 + 4 × 0.1 = 2.90×</code>. With 1-hour TTL, you write once and hit 5 times: <code>1 × 2.0 + 5 × 0.1 = 2.50×</code>.{{< /question >}}

Part 1 gave us the physics: exact token-ID prefixes, block boundaries, routing keys, TTL clocks, and hidden prompt scaffolding. Part 2 shows what happens when four real open-source agent harnesses—**OpenCode**, **Codex**, **pi**, and **DSH**—try to obey those physics in production code.
