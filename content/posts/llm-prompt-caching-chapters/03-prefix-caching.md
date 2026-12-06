+++
title = 'Prefix caching · LLM Prompt Caching'
navTitle = 'Prefix caching'
chapterNo = '03'
eyebrow = 'Part 1 · Chapter 03'
part = 1
weight = 3
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/prefix-caching/'
description = 'How engines keep KV blocks across requests, and why matching stops at the first changed token.'
+++

{{< fig n="3.1" caption="Within one request, KV caching avoids redoing prefill on every decoded token. Prefix caching keeps those KV blocks alive after Turn 1 finishes so Turn 2 starts where Turn 1 stopped." >}}
<svg viewBox="0 0 700 175" class="pc-svg" role="img" aria-label="Diagram showing Turn 1 writing KV blocks into a persistent prefix pool and Turn 2 reusing them across separate API requests">
  <defs>
    <marker id="m-ch3-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-ink"/>
    </marker>
  </defs>

  <!-- Turn 1 request -->
  <text x="16" y="34" font-size="12" class="svg-ink svg-bold">Turn 1</text>
  <rect x="84" y="14" width="230" height="32" rx="3" class="svg-active"/>
  <text x="199" y="34" text-anchor="middle" font-size="11" class="svg-ink">12,466 in + 99 out + 65 reas</text>
  <text x="328" y="34" font-size="10.5" class="svg-muted">14:24:40 UTC</text>

  <!-- Persist arrow -->
  <line x1="199" y1="46" x2="199" y2="70" class="svg-line-ink" marker-end="url(#m-ch3-ink)"/>
  <text x="212" y="62" font-size="10.5" class="svg-muted">keep KV blocks in pool</text>

  <!-- Persistent KV Pool -->
  <rect x="84" y="74" width="230" height="30" rx="3" class="svg-cached"/>
  <text x="199" y="93" text-anchor="middle" font-size="11" class="svg-ink svg-bold">Kept Prefix KV (12,544 tok)</text>
  <text x="328" y="93" font-size="10.5" class="svg-muted">98 full blocks × 128</text>

  <!-- Reuse arrow -->
  <line x1="199" y1="104" x2="199" y2="128" class="svg-line-ink" marker-end="url(#m-ch3-ink)"/>
  <text x="212" y="120" font-size="10.5" class="svg-ink">attach on Turn 2 (+14.9s)</text>

  <!-- Turn 2 request -->
  <text x="16" y="152" font-size="12" class="svg-ink svg-bold">Turn 2</text>
  <rect x="84" y="132" width="230" height="32" rx="3" class="svg-cached"/>
  <text x="199" y="152" text-anchor="middle" font-size="11" class="svg-ink">12,544 cached (skipped)</text>
  <rect x="318" y="132" width="132" height="32" rx="3" class="svg-active"/>
  <text x="384" y="152" text-anchor="middle" font-size="11" class="svg-ink svg-bold">+6,079 prefill</text>
  <text x="462" y="152" font-size="10.5" class="svg-muted">14:24:55 UTC</text>
</svg>
{{< /fig >}}

### Keeping the cache after a request

In a bare server, the moment Turn 1 emits its stop token, the scheduler frees Turn 1's KV pages back to the GPU allocator. **Prefix caching** changes one decision: mark those pages as freeable, not erased, and index them by the exact token sequence that produced them.

When Turn 2 arrives 14.9 seconds later, the server matches Turn 2's opening tokens against that index. Every matched page is pinned straight into Turn 2's attention table with zero recomputation, and prefill runs only on the new tail.

### Tokens, not text

Matching happens strictly on **token IDs**, never on raw characters or semantic similarity. Revisit the stray space from [Chapter 1](/posts/llm-prompt-caching/reading-a-prompt/): changing `" files"` to `"  files"` shifts token IDs from `[3626]` to `[220, 3626]`, so the prefix matcher stops dead right before that space even though a human sees identical English.

Chat templates amplify this rule. JSON tool schemas, XML tags, and role delimiters all serialize into tokens before lookup; reordering two keys in a tool definition changes the token IDs and breaks the match.

### How an engine decides how much to reuse

Engines do not index every single token position—bookkeeping per token would bloat memory and slow lookups. Instead, they allocate KV memory in fixed-size {{< term "blocks" "vLLM defaults to 16-token blocks (configurable up to 32/64/128); DeepSeek uses 64- or 128-token blocks; LMCache defaults to 256-token chunks." >}} (or chunks) and cache only **complete** blocks.

You can watch this rounding rule live inside our 81-turn OpenCode trace. Every single one of the 79 warm turns reported a `cache_read` count divisible by **128**. On Turn 1, the model read 12,466 prompt tokens and generated 99 output tokens plus 65 reasoning tokens (12,630 total, since DeepSeek keeps reasoning tokens inside the cached prefix across tool turns). On Turn 2, the server rounded 12,630 down to `98 × 128 = 12,544` cached tokens and recomputed the leftover 86 tokens alongside the 5,993 new tool-output tokens (`86 + 5,993 = 6,079`).

{{< stepfig id="fig-block-lookup" n="3.2" label="Block-boundary prefix lookup on Turn 1 -> Turn 2 of our OpenCode trace" steps="4" >}}
<svg viewBox="0 0 700 215" class="pc-svg" role="img" aria-label="Four-step number-line diagram showing how 12,630 shared tokens round down to 98 full 128-token blocks (12,544) leaving 86 partial-block tokens plus 5,993 new tokens to recompute">
  <!-- Number line baseline: 0 to 18,623 mapped x=40 to x=660 (620px -> 0.03329 px/tok) -->
  <!-- 12,544 -> 417.6px (x=457.6); 12,630 -> 420.5px (x=460.5); zoom callout for boundary -->
  <line x1="40" y1="162" x2="660" y2="162" class="svg-line-ink"/>
  <line x1="40" y1="156" x2="40" y2="168" class="svg-line-ink"/>
  <line x1="458" y1="156" x2="458" y2="168" class="svg-line-ink"/>
  <line x1="660" y1="156" x2="660" y2="168" class="svg-line-ink"/>
  <text x="40" y="184" text-anchor="middle" font-size="11" class="svg-muted">0</text>
  <text x="458" y="184" text-anchor="middle" font-size="11" class="svg-ink">12,544</text>
  <text x="660" y="184" text-anchor="middle" font-size="11" class="svg-muted">18,623</text>

  <!-- STEP 1: Turn 1 wrote 12,630 tokens -->
  <g data-s="1">
    <text x="40" y="34" font-size="12" class="svg-ink svg-bold">Turn 1 total: 12,466 in + 99 out + 65 reasoning = 12,630 tokens</text>
    <rect x="40" y="64" width="424" height="36" rx="3" class="svg-active"/>
    <text x="252" y="86" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">12,630 tokens processed &amp; written</text>
    <text x="40" y="128" font-size="11" class="svg-muted">Engine packs them into 128-token blocks: 98 full blocks + 86 leftover tokens.</text>
  </g>

  <!-- STEP 2: Turn 2 arrives with 18,623 tokens -->
  <g data-s="2">
    <text x="40" y="34" font-size="12" class="svg-ink svg-bold">Turn 2 arrives: 18,623 prompt tokens</text>
    <rect x="40" y="64" width="424" height="36" rx="3" class="svg-cached"/>
    <text x="252" y="86" text-anchor="middle" font-size="11.5" class="svg-ink">Exact token match: 0 .. 12,630</text>
    <rect x="464" y="64" width="196" height="36" rx="3" class="svg-active"/>
    <text x="562" y="86" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">New: +5,993</text>
    <text x="40" y="128" font-size="11" class="svg-muted">The prefix matches byte-for-byte through token 12,630.</text>
  </g>

  <!-- STEP 3: Round down to whole 128-token block boundary -->
  <g data-s="3">
    <text x="40" y="34" font-size="12" class="svg-ink svg-bold">Round down to whole 128-token blocks: floor(12,630 / 128) × 128 = 12,544</text>
    <rect x="40" y="64" width="414" height="36" rx="3" class="svg-cached"/>
    <text x="247" y="86" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">98 full blocks = 12,544 tokens [CACHE HIT]</text>
    <!-- Partial block zoomed slightly so it is visible -->
    <rect x="454" y="64" width="10" height="36" rx="1" class="svg-miss-solid"/>
    <line x1="459" y1="64" x2="459" y2="52" class="svg-accent-stroke"/>
    <text x="459" y="48" text-anchor="middle" font-size="10.5" class="svg-miss-txt svg-bold">86 tok (partial block #99)</text>
    <rect x="464" y="64" width="196" height="36" rx="3" class="svg-active"/>
    <text x="562" y="86" text-anchor="middle" font-size="11.5" class="svg-ink">New: 5,993</text>
    <text x="40" y="128" font-size="11" class="svg-muted">Block #99 was incomplete after Turn 1, so it was not hashed into the prefix pool.</text>
  </g>

  <!-- STEP 4: Final split matching trace -->
  <g data-s="4">
    <text x="40" y="34" font-size="12" class="svg-ink svg-bold">Reported Turn 2 usage: 12,544 cached + 6,079 uncached = 18,623</text>
    <rect x="40" y="64" width="414" height="36" rx="3" class="svg-cached"/>
    <text x="247" y="86" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">12,544 cached read (67.4%)</text>
    <rect x="454" y="64" width="206" height="36" rx="3" class="svg-active"/>
    <text x="557" y="86" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">6,079 recomputed</text>
    <text x="40" y="128" font-size="11" class="svg-ink">86 partial-block tokens + 5,993 new tokens = 6,079 uncached (exact trace match).</text>
  </g>
</svg>
<div class="stepfig-captions">
  <p data-cap="1"><span class="lf-step-name">Turn 1 finishes</span> Turn 1 processed 12,466 prompt tokens and generated 99 output tokens plus 65 reasoning tokens (12,630 total), filling 98 complete 128-token blocks with 86 tokens left over.</p>
  <p data-cap="2"><span class="lf-step-name">Turn 2 arrives</span> Turn 2 resends those 12,630 tokens plus 5,993 tokens of tool output, totaling 18,623 input tokens.</p>
  <p data-cap="3"><span class="lf-step-name">Snap to block boundary</span> The engine rounds the matched prefix down to complete blocks: <code>98 × 128 = 12,544</code>. The partial 99th block (86 tokens) misses.</p>
  <p data-cap="4"><span class="lf-step-name">Recompute the tail</span> Those 86 partial-block tokens combine with the 5,993 fresh tokens to produce the exact <code>6,079</code> uncached tokens logged in the trace.</p>
</div>
{{< /stepfig >}}

### Why an early change costs everything

Block-based engines identify each block not just by its own tokens, but by a **chained hash**: `hash(parent_block_hash, current_block_tokens)`. That matches the math of causal attention—block 5's KV tensors depend on blocks 0 through 4, so block 5 cannot be reused if block 0 changed.

Here is vLLM's exact implementation ([`vllm-project/vllm@2d97547718d5`, `vllm/v1/core/kv_cache_utils.py#L747-L777`](https://github.com/vllm-project/vllm/blob/2d97547718d5fd98d2cde463ae3ae59f71824333/vllm/v1/core/kv_cache_utils.py#L747-L777)):

```python
def hash_block_tokens(
    hash_function: Callable[[Any], bytes],
    parent_block_hash: BlockHash | None,
    curr_block_token_ids: Sequence[int],
    extra_keys: tuple[Any, ...] | None = None,
) -> BlockHash:
    if not parent_block_hash:
        parent_block_hash = NONE_HASH
    curr_block_token_ids_tuple = tuple(curr_block_token_ids)
    return BlockHash(
        hash_function((parent_block_hash, curr_block_token_ids_tuple, extra_keys))
    )
```

Line 776 (`hash_function((parent_block_hash, curr_block_token_ids_tuple, extra_keys))`) proves why an early edit costs everything: flipping one token in block 0 changes `parent_block_hash` for block 1, which flips block 2, all the way to block 718. Put a live clock at token 40 of our Turn 40 prompt (92,047 tokens) and you recompute all 92,047 tokens; put that same clock at the end and 91,904 tokens hit the cache.

{{< fig n="3.3" caption="Chained block hashing H(prev_hash, block_k) mirrors causal attention. A changing timestamp in block 0 flips every downstream block hash; moving that same timestamp to the end keeps 99.8% cached." >}}
<svg viewBox="0 0 700 185" class="pc-svg" role="img" aria-label="Two-row shared-scale bar comparing a timestamp at token 40 causing a full 92,047-token miss against a timestamp at the end preserving 91,904 cached tokens">
  <!-- Scale: 0 to 95,000 mapped x=115 to x=645 (530px -> 5.579px per 1k) -->
  <!-- Row 1: Clock at token 40 -> full miss (513.5px) -->
  <text x="105" y="54" text-anchor="end" font-size="11.5" class="svg-miss-txt svg-bold">Clock at ~40</text>
  <rect x="115" y="34" width="6" height="32" rx="1" class="svg-miss-bar"/>
  <rect x="121" y="34" width="507.5" height="32" rx="2" class="svg-miss-box"/>
  <line x1="118" y1="34" x2="118" y2="21" class="svg-accent-stroke"/>
  <text x="118" y="16" text-anchor="start" font-size="10.5" class="svg-miss-txt svg-bold">1 changed token flips H(block 0)</text>
  <text x="375" y="54" text-anchor="middle" font-size="11.5" class="svg-miss-txt svg-bold">All 719 blocks miss -> 92,047 recomputed</text>

  <!-- Row 2: Clock at end -> 91,904 cached (512.7px) + 143 new (4px) -->
  <text x="105" y="130" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Clock at end</text>
  <rect x="115" y="110" width="512.7" height="32" rx="2" class="svg-cached"/>
  <rect x="627.7" y="110" width="4" height="32" rx="1" class="svg-active"/>
  <text x="371" y="130" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">718 blocks hit -> 91,904 cached (99.8%)</text>
  <line x1="630" y1="110" x2="630" y2="96" class="svg-line-ink"/>
  <text x="630" y="92" text-anchor="end" font-size="10.5" class="svg-ink svg-bold">+143 recomputed</text>

  <!-- Axis -->
  <line x1="115" y1="158" x2="645" y2="158" class="svg-line"/>
  <text x="115" y="174" text-anchor="middle" font-size="10.5" class="svg-muted">0</text>
  <text x="291" y="174" text-anchor="middle" font-size="10.5" class="svg-muted">30k</text>
  <text x="468" y="174" text-anchor="middle" font-size="10.5" class="svg-muted">60k</text>
  <text x="628" y="174" text-anchor="middle" font-size="10.5" class="svg-muted">92,047 tok</text>
</svg>
{{< /fig >}}

### How open engines do it

Three open serving designs implement this same prefix rule with different data structures:

| Engine / Layer | Index structure | Unit | Reference (pinned commit) |
|---|---|---|---|
| **vLLM APC** | Hash table of chained `BlockHash` keys | Fixed block (16+ tok) | [`vllm/v1/core/kv_cache_utils.py`](https://github.com/vllm-project/vllm/blob/2d97547718d5fd98d2cde463ae3ae59f71824333/vllm/v1/core/kv_cache_utils.py#L747-L777) |
| **SGLang RadixAttention** | Compressed prefix tree (radix tree) with LRU leaves | Variable edge (down to 1 tok) | [`python/sglang/srt/mem_cache/radix_cache.py`](https://github.com/sgl-project/sglang/blob/66c52a1900e0455bc3c83227a35618eed65dcf05/python/sglang/srt/mem_cache/radix_cache.py) |
| **LMCache** | Chained chunk hashes across external tiers | Chunk (default 256 tok) | [`lmcache/v1/client/chunk_hashes.py`](https://github.com/LMCache/LMCache/blob/eb8e5d6f986a07d5cca05325cdf2f965db5b7d91/lmcache/v1/client/chunk_hashes.py) |

All three obey the same invariant: exact token-ID match starting at index 0, stopping at the first divergence.

{{< question q=`Your prompt is 10,000 tokens long. On Turn 2 you append 50 new tokens, and your provider caches in 128-token blocks. How many tokens will report as <code>cache_read</code>, and why is it smaller than 10,000?` >}}<code>floor(10,000 / 128) × 128 = 78 × 128 = 9,984</code> tokens. The last 16 tokens of Turn 1 sat in an incomplete 79th block, so Turn 2 recomputes those 16 tokens plus the 50 new tokens (66 uncached).{{< /question >}}

On a single GPU with unlimited memory, that would end Part 1. Production providers run fleets of hundreds of GPUs where memory overflows and load balancers sit in front—which introduces two new ways a perfectly byte-identical prompt can still miss.
