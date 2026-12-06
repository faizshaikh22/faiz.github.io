+++
title = 'Scorecard and checklist · LLM Prompt Caching'
navTitle = 'Scorecard and checklist'
chapterNo = '—'
eyebrow = 'Part 2 · Scorecard'
part = 2
weight = 13
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/scorecard/'
description = 'All seven rules across four harnesses, why headline hit rates mislead, and how to audit a harness yourself.'
+++

### The scores

All four harnesses were audited at the pinned public commits linked above: [`anomalyco/opencode@6868da22c44a`](https://github.com/anomalyco/opencode/tree/6868da22c44a9aa29a697473ec65f40f8fbc77a1), [`openai/codex@906c97adca78`](https://github.com/openai/codex/tree/906c97adca78d67e0e9852c7178a305131b94c8f), [`earendil-works/pi@35690c6ded0c`](https://github.com/earendil-works/pi/tree/35690c6ded0c2f8bd5d53055694c794efd028dc0), and [`deepseek-ai/deepseek-harness@841f76d3c519`](https://github.com/deepseek-ai/deepseek-harness/tree/841f76d3c51966375ebed9b25512ebce4ac02079).

| Rule | OpenCode | Codex | pi | DSH |
|---|---|---|---|---|
| **1. Keep the start fixed** | `follows` | `follows` | `follows` | `follows` |
| **2. Keep the tool list fixed** | `follows` | `partly` | `follows` | `follows` |
| **3. Keep request settings fixed** | `partly` | `follows` | `partly` | `follows` |
| **4. Only append (+ settings)** | `partly` | `follows` | `follows` | `partly` |
| **5. Tell the provider where to route** | `follows` | `follows` | `follows` | `follows` |
| **6. Keep the cache warm when it pays** | `partly` | `partly` | `follows` | `partly` |
| **7. Trim without changing the start** | `follows` | `partly` | `partly` | `follows` |

Every harness gets the basics right (Rules 1 and 5). Where they diverge is the subtle edge cases: dynamic MCP tool reloads, in-place image or tool-output pruning, cold compaction prompts, and active TTL warming.

### Why the headline numbers don't compare

If two teams both report a "95% cache hit rate," the numbers are rarely comparable. First, denominators drift across APIs: on Anthropic, dividing `cache_read_input_tokens` by `input_tokens + cache_read_input_tokens` while dropping `cache_creation_input_tokens` artificially inflates the hit rate. Always include all three buckets in the denominator: `cache_read / (uncached_input + cache_write + cache_read)`.

Second, session length dominates any single percentage. Our 81-turn OpenCode trace hit **97.19%** overall, yet after Turn 2 that exact same harness sat at just **40.3%** (`12,544 / (12,466 + 18,623)`). Short 3-turn chats look poor even on a flawless harness, while 100-turn coding loops look strong even with occasional misses.

Third, provider TTLs mask harness gaps. A harness without keep-alive pings still logs 97%+ on DeepSeek's hours-long automatic disk cache (our trace survived a 6-minute pause at Turn 65 with a 95.0% hit). That exact same pause on a 5-minute Anthropic TTL triggers a full cold write.

### What would move each harness

For OpenCode, the biggest caching upgrades are an economically gated idle warmer (matching pi's expected-savings formula) for 5-minute TTL providers, plus deferring `boundImages` stripping until compaction so image-heavy sessions do not rewrite earlier history mid-prefix.

For Codex, passing the active `tools` slice into local fallback compaction prompts (`compact.rs#L335`) would let local compaction reuse the live tool prefix, and supporting inline or deferred tool updates would prevent mid-session MCP refreshes from breaking the prefix.

For pi, switching `buildSummarizationContext` (`compaction.ts#L684`) to append the compaction directive onto the active conversation prefix—as DSH and OpenCode already do—would eliminate cold-prefill bills on every compaction event.

For DSH, adding an opt-in idle cache warmer for short-TTL third-party routes under `llm-pi-ai` and gating `ToolResultPruner` against prefix invalidation cost would close its remaining two gaps.

### Score a harness yourself

You do not need provider internals to audit any agent harness. Start by logging the core fields on every LLM turn: `turn`, `timestamp`, `gap_seconds`, `uncached_input`, `cache_write`, `cache_read`, `output`, `model`, and `reasoning_effort`.

Next, compute the effective input cost ratio on every session:

```python
total_in = uncached_input + cache_write + cache_read
eff_ratio = (uncached_input * 1.0 + cache_write * write_mult + cache_read * read_mult) / total_in
```

Compare `eff_ratio` against the theoretical floor (`read_mult`, such as `0.10`). Any turn where `cache_read` drops below the previous turn's `cache_read` is a prefix break, routing miss, or TTL expiry—check `gap_seconds` first to separate TTL expiry from a prompt edit.

Finally, dump the exact serialized JSON request bodies for two consecutive turns (`N` and `N + 1`) and diff them from byte 0. The first differing character in `tools`, `system`, `reasoning`, or `messages[0..k]` pinpoints the exact token where the prefix broke.

{{< question q=`Your trace logs Turn 19 with <code>cache_read = 80,000</code> and Turn 20 (9 seconds later, same model, same session key) with <code>cache_read = 12,800</code> and <code>uncached_input = 69,000</code>. It is not a TTL expiry (only 9 seconds passed) and not a line-1 timestamp (12,800 tokens still hit). What happened?` >}}Something mutated around token <strong>12,800</strong>—right after the system prompt and tool schemas (which stayed intact), inside early conversation history. Common culprits are an in-place tool-output pruner, image stripping, or deleting an earlier ephemeral reminder block.{{< /question >}}

### Sources

Local OpenCode trace: 81-turn `deepseek-v4-flash` (`opencode-go`) session exported and sanitized from local OpenCode SQLite storage (all private paths, project names, and prompt text excluded).

Provider documentation:
- Anthropic Prompt Caching: [platform.claude.com/docs/en/build-with-claude/prompt-caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- OpenAI Prompt Caching: [platform.openai.com/docs/guides/prompt-caching](https://platform.openai.com/docs/guides/prompt-caching)
- Google Gemini API Context Caching: [ai.google.dev/gemini-api/docs/caching](https://ai.google.dev/gemini-api/docs/caching)
- DeepSeek Context Caching: [api-docs.deepseek.com/guides/kv_cache](https://api-docs.deepseek.com/guides/kv_cache)

Model and serving-engine repositories (pinned commits):
- Gemma 3 configs and causal mask: [`google/gemma_pytorch@014acb7ac456`](https://github.com/google/gemma_pytorch/tree/014acb7ac4563a5f77c76d7ff98f31b568c16508)
- vLLM Automatic Prefix Caching: [`vllm-project/vllm@2d97547718d5`](https://github.com/vllm-project/vllm/tree/2d97547718d5fd98d2cde463ae3ae59f71824333)
- SGLang RadixAttention and HiCache: [`sgl-project/sglang@66c52a1900e0`](https://github.com/sgl-project/sglang/tree/66c52a1900e0455bc3c83227a35618eed65dcf05)
- LMCache: [`LMCache/LMCache@eb8e5d6f986a`](https://github.com/LMCache/LMCache/tree/eb8e5d6f986a07d5cca05325cdf2f965db5b7d91)
- NVIDIA Dynamo KVBM and KV Router: [`ai-dynamo/dynamo@3bc5aa3d7af8`](https://github.com/ai-dynamo/dynamo/tree/3bc5aa3d7af858d9c96a6ae5637f24eb334a67d3)
- llm-d Prefix-Cache-Aware Routing: [`llm-d/llm-d@5f24633e0d68`](https://github.com/llm-d/llm-d/tree/5f24633e0d68cfd02b1876cb650fc5272b714212)

Agent harnesses audited (pinned commits):
- OpenCode: [`anomalyco/opencode@6868da22c44a`](https://github.com/anomalyco/opencode/tree/6868da22c44a9aa29a697473ec65f40f8fbc77a1)
- Codex: [`openai/codex@906c97adca78`](https://github.com/openai/codex/tree/906c97adca78d67e0e9852c7178a305131b94c8f)
- pi: [`earendil-works/pi@35690c6ded0c`](https://github.com/earendil-works/pi/tree/35690c6ded0c2f8bd5d53055694c794efd028dc0)
- DSH: [`deepseek-ai/deepseek-harness@841f76d3c519`](https://github.com/deepseek-ai/deepseek-harness/tree/841f76d3c51966375ebed9b25512ebce4ac02079)

Visual attention references: [Transformer Explainer](https://poloclub.github.io/transformer-explainer/) and [The Illustrated Transformer](https://jalammar.github.io/illustrated-transformer/).

<p class="pc-disclaimer">All observations above are my own notes from reading public code, provider docs, and my local OpenCode traces at the pinned commits listed.</p>
