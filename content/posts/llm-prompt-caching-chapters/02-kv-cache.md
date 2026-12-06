+++
title = 'The KV cache · LLM Prompt Caching'
navTitle = 'The KV cache'
chapterNo = '02'
eyebrow = 'Part 1 · Chapter 02'
part = 1
weight = 2
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/kv-cache/'
description = 'What the model stores for each token, and why it can outgrow the model weights.'
+++

{{< fig n="2.1" caption="A transformer stacks dozens of layers. For every token processed, each layer saves two small vectors—its Key (K) and Value (V)—so later tokens can attend back without rerunning earlier layers." >}}
<svg viewBox="0 0 700 185" class="pc-svg" role="img" aria-label="Grid showing transformer layers stacked vertically and prompt tokens across horizontally, each cell holding a K and V vector">
  <!-- Column headers (tokens) -->
  <text x="150" y="24" text-anchor="middle" font-size="11" class="svg-ink svg-bold">tok 1</text>
  <text x="240" y="24" text-anchor="middle" font-size="11" class="svg-ink svg-bold">tok 2</text>
  <text x="330" y="24" text-anchor="middle" font-size="11" class="svg-ink svg-bold">tok 3</text>
  <text x="420" y="24" text-anchor="middle" font-size="11" class="svg-muted">...</text>
  <text x="510" y="24" text-anchor="middle" font-size="11" class="svg-ink svg-bold">tok N</text>
  <text x="615" y="24" text-anchor="middle" font-size="11" class="svg-ink svg-bold">tok N+1</text>

  <!-- Row 1: Layer 1 -->
  <text x="95" y="54" text-anchor="end" font-size="11.5" class="svg-ink">Layer 1</text>
  <rect x="112" y="34" width="76" height="30" rx="3" class="svg-cached"/><text x="150" y="53" text-anchor="middle" font-size="11" class="svg-ink">K₁ | V₁</text>
  <rect x="202" y="34" width="76" height="30" rx="3" class="svg-cached"/><text x="240" y="53" text-anchor="middle" font-size="11" class="svg-ink">K₂ | V₂</text>
  <rect x="292" y="34" width="76" height="30" rx="3" class="svg-cached"/><text x="330" y="53" text-anchor="middle" font-size="11" class="svg-ink">K₃ | V₃</text>
  <text x="420" y="53" text-anchor="middle" font-size="12" class="svg-muted">···</text>
  <rect x="472" y="34" width="76" height="30" rx="3" class="svg-cached"/><text x="510" y="53" text-anchor="middle" font-size="11" class="svg-ink">Kₙ | Vₙ</text>
  <rect x="577" y="34" width="76" height="30" rx="3" class="svg-active"/><text x="615" y="53" text-anchor="middle" font-size="11" class="svg-ink svg-bold">K | V</text>

  <!-- Row 2: Layer 2 -->
  <text x="95" y="94" text-anchor="end" font-size="11.5" class="svg-ink">Layer 2</text>
  <rect x="112" y="74" width="76" height="30" rx="3" class="svg-cached"/><text x="150" y="93" text-anchor="middle" font-size="11" class="svg-ink">K₁ | V₁</text>
  <rect x="202" y="74" width="76" height="30" rx="3" class="svg-cached"/><text x="240" y="93" text-anchor="middle" font-size="11" class="svg-ink">K₂ | V₂</text>
  <rect x="292" y="74" width="76" height="30" rx="3" class="svg-cached"/><text x="330" y="93" text-anchor="middle" font-size="11" class="svg-ink">K₃ | V₃</text>
  <text x="420" y="93" text-anchor="middle" font-size="12" class="svg-muted">···</text>
  <rect x="472" y="74" width="76" height="30" rx="3" class="svg-cached"/><text x="510" y="93" text-anchor="middle" font-size="11" class="svg-ink">Kₙ | Vₙ</text>
  <rect x="577" y="74" width="76" height="30" rx="3" class="svg-active"/><text x="615" y="93" text-anchor="middle" font-size="11" class="svg-ink svg-bold">K | V</text>

  <!-- Ellipsis row -->
  <text x="95" y="124" text-anchor="end" font-size="11.5" class="svg-muted">...</text>
  <text x="330" y="124" text-anchor="middle" font-size="11.5" class="svg-muted">62 layers in Gemma 3 27B</text>

  <!-- Row 3: Layer L -->
  <text x="95" y="156" text-anchor="end" font-size="11.5" class="svg-ink">Layer L</text>
  <rect x="112" y="136" width="76" height="30" rx="3" class="svg-cached"/><text x="150" y="155" text-anchor="middle" font-size="11" class="svg-ink">K₁ | V₁</text>
  <rect x="202" y="136" width="76" height="30" rx="3" class="svg-cached"/><text x="240" y="155" text-anchor="middle" font-size="11" class="svg-ink">K₂ | V₂</text>
  <rect x="292" y="136" width="76" height="30" rx="3" class="svg-cached"/><text x="330" y="155" text-anchor="middle" font-size="11" class="svg-ink">K₃ | V₃</text>
  <text x="420" y="155" text-anchor="middle" font-size="12" class="svg-muted">···</text>
  <rect x="472" y="136" width="76" height="30" rx="3" class="svg-cached"/><text x="510" y="155" text-anchor="middle" font-size="11" class="svg-ink">Kₙ | Vₙ</text>
  <rect x="577" y="136" width="76" height="30" rx="3" class="svg-active"/><text x="615" y="155" text-anchor="middle" font-size="11" class="svg-ink svg-bold">K | V</text>
</svg>
{{< /fig >}}

### What the notes really are

At every layer, a token produces three short lists of numbers: a **Query** (`Q`, what this token is looking for), a **Key** (`K`, a label advertising what this token contains), and a **Value** (`V`, the payload it hands over when matched).

To compute token 4's output, the layer multiplies `Q₄` against every Key `K₁..K₄`, turns those four match scores into weights that sum to 1, and takes a weighted mix of `V₁..V₄`. Once token 4 finishes, nobody will ever need `Q₄` again—so the model drops `Q₄` and stores only `K₄` and `V₄`. That stored table is the **KV cache**.

{{< stepfig id="fig-qkv-math" n="2.2" label="Attention arithmetic on four tokens (d = 2, checkable by hand)" steps="5" >}}
<svg viewBox="0 0 700 245" class="pc-svg" role="img" aria-label="Five-step hand-checkable Q, K, V attention calculation on four tokens showing dot products, softmax weights, weighted Value sum, and keeping only K and V in cache">
  <!-- Header row: 4 tokens -->
  <rect x="140" y="16" width="122" height="28" rx="3" class="svg-cached"/><text x="201" y="34" text-anchor="middle" font-size="11.5" class="svg-ink">1: "The"</text>
  <rect x="274" y="16" width="122" height="28" rx="3" class="svg-cached"/><text x="335" y="34" text-anchor="middle" font-size="11.5" class="svg-ink">2: "cat"</text>
  <rect x="408" y="16" width="122" height="28" rx="3" class="svg-cached"/><text x="469" y="34" text-anchor="middle" font-size="11.5" class="svg-ink">3: "sat"</text>
  <rect x="542" y="16" width="122" height="28" rx="3" class="svg-active"/><text x="603" y="34" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">4: "down"</text>

  <!-- Static K and V rows -->
  <text x="128" y="72" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Keys (K)</text>
  <rect x="140" y="54" width="122" height="26" rx="2" class="svg-surface"/><text x="201" y="71" text-anchor="middle" font-size="11" class="svg-ink">[0, 0]</text>
  <rect x="274" y="54" width="122" height="26" rx="2" class="svg-surface"/><text x="335" y="71" text-anchor="middle" font-size="11" class="svg-ink">[1, 0]</text>
  <rect x="408" y="54" width="122" height="26" rx="2" class="svg-surface"/><text x="469" y="71" text-anchor="middle" font-size="11" class="svg-ink">[0, 2]</text>
  <rect x="542" y="54" width="122" height="26" rx="2" class="svg-active"/><text x="603" y="71" text-anchor="middle" font-size="11" class="svg-ink">[2, 1]</text>

  <text x="128" y="106" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Values (V)</text>
  <rect x="140" y="88" width="122" height="26" rx="2" class="svg-surface"/><text x="201" y="105" text-anchor="middle" font-size="11" class="svg-ink">[0, 0]</text>
  <rect x="274" y="88" width="122" height="26" rx="2" class="svg-surface"/><text x="335" y="105" text-anchor="middle" font-size="11" class="svg-ink">[2, 0]</text>
  <rect x="408" y="88" width="122" height="26" rx="2" class="svg-surface"/><text x="469" y="105" text-anchor="middle" font-size="11" class="svg-ink">[1, 2]</text>
  <rect x="542" y="88" width="122" height="26" rx="2" class="svg-active"/><text x="603" y="105" text-anchor="middle" font-size="11" class="svg-ink">[0, 2]</text>

  <!-- STEP 1: Pick Q4 -->
  <g data-s="1">
    <rect x="140" y="138" width="524" height="82" rx="4" class="svg-surface"/>
    <text x="402" y="166" text-anchor="middle" font-size="13" class="svg-ink svg-bold">Token 4 builds its Query:  Q₄ = [1, 1]</text>
    <text x="402" y="192" text-anchor="middle" font-size="11" class="svg-muted">Tokens 1–3 already stored K₁..K₃ and V₁..V₃ in memory.</text>
    <text x="402" y="210" text-anchor="middle" font-size="11" class="svg-muted">Token 4 needs to match Q₄ against all four Keys.</text>
  </g>

  <!-- STEP 2: Dot products & /sqrt(2) -->
  <g data-s="2">
    <text x="128" y="148" text-anchor="end" font-size="11" class="svg-ink svg-bold">Q₄ · K</text>
    <rect x="140" y="130" width="122" height="28" rx="2" class="svg-active"/><text x="201" y="148" text-anchor="middle" font-size="11" class="svg-ink">0</text>
    <rect x="274" y="130" width="122" height="28" rx="2" class="svg-active"/><text x="335" y="148" text-anchor="middle" font-size="11" class="svg-ink">1</text>
    <rect x="408" y="130" width="122" height="28" rx="2" class="svg-active"/><text x="469" y="148" text-anchor="middle" font-size="11" class="svg-ink">2</text>
    <rect x="542" y="130" width="122" height="28" rx="2" class="svg-active"/><text x="603" y="148" text-anchor="middle" font-size="11" class="svg-ink svg-bold">3</text>

    <text x="128" y="186" text-anchor="end" font-size="11" class="svg-muted">÷ √2 (1.414)</text>
    <rect x="140" y="168" width="122" height="28" rx="2" class="svg-surface"/><text x="201" y="186" text-anchor="middle" font-size="11" class="svg-muted">0.00</text>
    <rect x="274" y="168" width="122" height="28" rx="2" class="svg-surface"/><text x="335" y="186" text-anchor="middle" font-size="11" class="svg-muted">0.71</text>
    <rect x="408" y="168" width="122" height="28" rx="2" class="svg-surface"/><text x="469" y="186" text-anchor="middle" font-size="11" class="svg-muted">1.41</text>
    <rect x="542" y="168" width="122" height="28" rx="2" class="svg-surface"/><text x="603" y="186" text-anchor="middle" font-size="11" class="svg-ink svg-bold">2.12</text>
    <text x="402" y="218" text-anchor="middle" font-size="10.5" class="svg-muted">Example: Q₄ · K₄ = (1×2) + (1×1) = 3, then 3 ÷ √2 ≈ 2.12</text>
  </g>

  <!-- STEP 3: Softmax weights -->
  <g data-s="3">
    <text x="128" y="150" text-anchor="end" font-size="11" class="svg-ink svg-bold">softmax</text>
    <rect x="140" y="132" width="122" height="30" rx="2" class="svg-cached"/><text x="201" y="151" text-anchor="middle" font-size="11.5" class="svg-ink">0.06</text>
    <rect x="274" y="132" width="122" height="30" rx="2" class="svg-cached"/><text x="335" y="151" text-anchor="middle" font-size="11.5" class="svg-ink">0.13</text>
    <rect x="408" y="132" width="122" height="30" rx="2" class="svg-cached"/><text x="469" y="151" text-anchor="middle" font-size="11.5" class="svg-ink">0.27</text>
    <rect x="542" y="132" width="122" height="30" rx="2" class="svg-active"/><text x="603" y="151" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">0.54</text>

    <!-- Visual bar widths under weights -->
    <rect x="140" y="172" width="7" height="10" rx="1" class="svg-cached"/>
    <rect x="274" y="172" width="16" height="10" rx="1" class="svg-cached"/>
    <rect x="408" y="172" width="33" height="10" rx="1" class="svg-cached"/>
    <rect x="542" y="172" width="66" height="10" rx="1" class="svg-ink-bar"/>
    <text x="402" y="212" text-anchor="middle" font-size="11" class="svg-ink">0.06 + 0.13 + 0.27 + 0.54 = 1.00 (weights sum to 1)</text>
  </g>

  <!-- STEP 4: Weighted mix of V -->
  <g data-s="4">
    <rect x="140" y="132" width="524" height="90" rx="4" class="svg-surface"/>
    <text x="402" y="156" text-anchor="middle" font-size="11" class="svg-muted">0.06·[0,0] + 0.13·[2,0] + 0.27·[1,2] + 0.54·[0,2]</text>
    <text x="402" y="184" text-anchor="middle" font-size="13" class="svg-ink svg-bold">Output vector for token 4 = [0.53, 1.61]</text>
    <text x="402" y="208" text-anchor="middle" font-size="10.5" class="svg-muted">Passed forward to the feed-forward block and next layer</text>
  </g>

  <!-- STEP 5: Q discarded, K & V kept -->
  <g data-s="5">
    <rect x="140" y="134" width="248" height="84" rx="4" class="svg-line-dashed"/>
    <text x="264" y="164" text-anchor="middle" font-size="12" class="svg-ink svg-bold">Q₄ = [1, 1]  DISCARDED</text>
    <text x="264" y="186" text-anchor="middle" font-size="10.5" class="svg-muted">Future tokens write their own Q;</text>
    <text x="264" y="203" text-anchor="middle" font-size="10.5" class="svg-muted">they never read Q₄.</text>

    <rect x="406" y="134" width="258" height="84" rx="4" class="svg-cached"/>
    <text x="535" y="164" text-anchor="middle" font-size="12" class="svg-ink svg-bold">K₄, V₄  KEPT IN KV CACHE</text>
    <text x="535" y="186" text-anchor="middle" font-size="10.5" class="svg-ink">Token 5 will dot Q₅ against K₁..K₄</text>
    <text x="535" y="203" text-anchor="middle" font-size="10.5" class="svg-ink">and mix V₁..V₄ directly.</text>
  </g>
</svg>
<div class="stepfig-captions">
  <p data-cap="1"><span class="lf-step-name">Build Q₄</span> Token 4 ("down") projects into a Query vector <code>[1, 1]</code>, while tokens 1–3 already have their Keys and Values stored.</p>
  <p data-cap="2"><span class="lf-step-name">Score and scale</span> Multiply Q₄ against each Key (<code>0, 1, 2, 3</code>) and divide by <code>√2</code> so large vector sizes do not push softmax into saturation.</p>
  <p data-cap="3"><span class="lf-step-name">Softmax weights</span> Exponentiating and normalizing turns the scaled scores into probabilities summing to 1.00, putting 54% of weight on token 4 and 27% on token 3.</p>
  <p data-cap="4"><span class="lf-step-name">Mix the Values</span> Multiply each token's Value vector by its weight and sum them to produce token 4's attention output <code>[0.53, 1.61]</code>.</p>
  <p data-cap="5"><span class="lf-step-name">Keep K and V, drop Q</span> Token 4's Query is never needed again. Only K₄ and V₄ remain in memory for every token that comes after.</p>
</div>
{{< /stepfig >}}

Real models scale those dot products by `1 / √d_head` (where `d_head` is usually 128 or 256 instead of 2) and run many independent attention heads in parallel at every layer. For an interactive browser walkthrough of multi-head attention, see Georgia Tech's [Transformer Explainer](https://poloclub.github.io/transformer-explainer/) and Jay Alammar's [The Illustrated Transformer](https://jalammar.github.io/illustrated-transformer/).

### Why decode needs it

Without a KV cache, generating each new token means running the entire prompt—plus every token generated so far—back through every layer just to rebuild Keys and Values you already computed one step ago. Generating 191 tokens after a 100,000-token prompt would force the GPU to recompute 19.1 million token states instead of 191.

{{< stepfig id="fig-why-decode" n="2.3" label="Why decode keeps the KV cache alive across output tokens" steps="4" >}}
<svg viewBox="0 0 700 205" class="pc-svg" role="img" aria-label="Four-step diagram comparing O(1) incremental KV updates during decode with quadratic recompute without a KV cache">
  <!-- Row labels -->
  <text x="16" y="30" font-size="11.5" class="svg-ink svg-bold">WITH KV CACHE (linear work per decode step)</text>

  <!-- Step 1: Prefill builds K/V for 1..N -->
  <g data-s="1">
    <rect x="16" y="44" width="380" height="36" rx="3" class="svg-active"/>
    <text x="206" y="66" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">Prefill: compute K, V for prompt tokens 1..N</text>
    <text x="412" y="66" font-size="11" class="svg-muted">-> store in GPU HBM</text>
    <text x="16" y="114" font-size="11" class="svg-muted">Work done: N tokens (12,466 on Turn 1)</text>
  </g>

  <!-- Step 2: Decode step 1 with KV cache -->
  <g data-s="2">
    <rect x="16" y="44" width="380" height="36" rx="3" class="svg-cached"/>
    <text x="206" y="66" text-anchor="middle" font-size="11.5" class="svg-ink">Prompt 1..N  [READ FROM CACHE]</text>
    <rect x="402" y="44" width="76" height="36" rx="3" class="svg-active"/>
    <text x="440" y="66" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">out 1</text>
    <text x="16" y="114" font-size="11" class="svg-ink">Decode step 1: compute only 1 new (K, V) pair and append it.</text>
  </g>

  <!-- Step 3: Decode step 2 with KV cache -->
  <g data-s="3">
    <rect x="16" y="44" width="380" height="36" rx="3" class="svg-cached"/>
    <text x="206" y="66" text-anchor="middle" font-size="11.5" class="svg-ink">Prompt 1..N  [CACHED]</text>
    <rect x="402" y="44" width="76" height="36" rx="3" class="svg-cached"/>
    <text x="440" y="66" text-anchor="middle" font-size="11" class="svg-ink">out 1</text>
    <rect x="484" y="44" width="76" height="36" rx="3" class="svg-active"/>
    <text x="522" y="66" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">out 2</text>
    <text x="16" y="114" font-size="11" class="svg-ink">Decode step 2: still 1 new (K, V) pair. Total new states for M tokens = M.</text>
  </g>

  <!-- Step 4: Compare WITHOUT KV cache -->
  <g data-s="4">
    <rect x="16" y="42" width="380" height="28" rx="3" class="svg-cached"/>
    <text x="206" y="60" text-anchor="middle" font-size="11" class="svg-ink">With KV cache: 1 new token per step</text>
    <rect x="402" y="42" width="52" height="28" rx="3" class="svg-cached"/><text x="428" y="60" text-anchor="middle" font-size="10.5" class="svg-ink">o1</text>
    <rect x="460" y="42" width="52" height="28" rx="3" class="svg-active"/><text x="486" y="60" text-anchor="middle" font-size="10.5" class="svg-ink svg-bold">o2</text>

    <line x1="16" y1="84" x2="684" y2="84" class="svg-line"/>
    <text x="16" y="106" font-size="11.5" class="svg-miss-txt svg-bold">WITHOUT KV CACHE (quadratic recompute)</text>

    <rect x="16" y="116" width="380" height="22" rx="2" class="svg-miss-box"/>
    <text x="206" y="131" text-anchor="middle" font-size="10.5" class="svg-miss-txt">Step 0: recompute 1..N</text>

    <rect x="16" y="142" width="432" height="22" rx="2" class="svg-miss-box"/>
    <text x="232" y="157" text-anchor="middle" font-size="10.5" class="svg-miss-txt">Step 1: recompute 1..N + o1 all over again</text>

    <rect x="16" y="168" width="484" height="22" rx="2" class="svg-miss-box"/>
    <text x="258" y="183" text-anchor="middle" font-size="10.5" class="svg-miss-txt">Step 2: recompute 1..N + o1 + o2 all over again</text>
    <text x="512" y="183" font-size="11" class="svg-miss-txt svg-bold">O(NM + M²)</text>
  </g>
</svg>
<div class="stepfig-captions">
  <p data-cap="1"><span class="lf-step-name">Prefill builds the initial table</span> One parallel pass computes K and V for all <code>N</code> prompt tokens and leaves them in GPU memory.</p>
  <p data-cap="2"><span class="lf-step-name">Decode step 1 reuses it</span> To generate the first reply token, the model computes K and V only for that single new position.</p>
  <p data-cap="3"><span class="lf-step-name">Decode step 2 stays constant</span> Every subsequent output token appends one column to the table instead of rebuilding earlier columns.</p>
  <p data-cap="4"><span class="lf-step-name">Without a KV cache, work explodes</span> Throwing K and V away after each token forces the GPU to re-prefill the entire growing prompt on every single output token.</p>
</div>
{{< /stepfig >}}

### How big it gets

That table of Keys and Values eats memory fast. For a standard transformer in 16-bit floating point (`bf16`, 2 bytes per number), each token stores `layers × kv_heads × head_dim × 2 (K and V) × 2 bytes`.

Plug in Google's public **Gemma 3 27B** architecture ([`google/gemma_pytorch@014acb7ac456`, `gemma/config.py#L277-L309`](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/config.py#L277-L309)): 62 layers, 32 attention heads, 16 {{< term "GQA" "Grouped-Query Attention shares one K/V head across multiple Q heads—here 2 Q heads per K/V head—halving KV memory with negligible quality loss." >}} KV heads, `head_dim = 128`, and a 5:1 {{< term "sliding window" "Gemma 3 alternates 5 local layers capped at 1,024 tokens with 1 global layer (10 global, 52 local in 27B), bounding local KV memory at any prompt length." >}} (`1,024` tokens). Let's size the KV cache at Turn 41 of our OpenCode trace (**92,655** tokens, inside Gemma 3 27B's 131,072-token window):

```python
def kv_bytes(layers, kv_heads, head_dim, tokens, dtype_bytes=2):
    return layers * kv_heads * head_dim * 2 * dtype_bytes * tokens

n = 92_655  # Turn 41 of our OpenCode trace
print("Full MHA: ", f"{kv_bytes(62, 32, 128, n) / 1e9:.2f} GB")   # 94.12 GB
print("Full GQA: ", f"{kv_bytes(62, 16, 128, n) / 1e9:.2f} GB")   # 47.06 GB
gemma3 = kv_bytes(10, 16, 128, n) + kv_bytes(52, 16, 128, 1024)
print("Gemma 3:  ", f"{gemma3 / 1e9:.2f} GB")                     # 8.03 GB
```

Without GQA or sliding windows, a single 92,655-token conversation takes **94.1 GB** of KV cache—1.7× larger than the 27B model's own **54.8 GB** of `bf16` weights. GQA cuts that in half to **47.1 GB**, and Gemma 3's 5:1 local/global hybrid brings it down to **8.0 GB** (for Gemma 3 4B at the same 92,655 tokens, hybrid attention cuts KV cache from 12.9 GB to **2.0 GB**).

{{< fig n="2.4" caption="Without architectural compression, one long session's KV cache dwarfs the model weights. GQA plus Gemma 3's 5:1 sliding window shrinks the same prompt from 94.1 GB down to 8.0 GB." >}}
<svg viewBox="0 0 700 200" class="pc-svg" role="img" aria-label="Horizontal bar chart comparing Gemma 3 27B weights (54.8 GB) against Full MHA KV cache (94.1 GB), Full GQA KV cache (47.1 GB), and Gemma 3 hybrid KV cache (8.0 GB) at 92,655 tokens">
  <!-- Scale: 0 to 100 GB -> x=165 to x=625 (460px = 100 GB -> 4.6px/GB) -->
  <line x1="165" y1="22" x2="165" y2="168" class="svg-line"/>
  <line x1="280" y1="22" x2="280" y2="168" class="svg-grid"/>
  <line x1="395" y1="22" x2="395" y2="168" class="svg-grid"/>
  <line x1="510" y1="22" x2="510" y2="168" class="svg-grid"/>
  <line x1="625" y1="22" x2="625" y2="168" class="svg-grid"/>

  <!-- Model weights: 54.8 GB -> 252.1px -->
  <text x="155" y="49" text-anchor="end" font-size="11.5" class="svg-ink">Weights (27.4B)</text>
  <rect x="165" y="32" width="252.1" height="24" rx="2" class="svg-cached"/>
  <text x="425" y="48" font-size="11.5" class="svg-ink">54.8 GB</text>

  <!-- Full MHA: 94.12 GB -> 433.0px -->
  <text x="155" y="85" text-anchor="end" font-size="11.5" class="svg-miss-txt svg-bold">KV: Full MHA</text>
  <rect x="165" y="68" width="433.0" height="24" rx="2" class="svg-miss-box"/>
  <text x="606" y="84" font-size="11.5" class="svg-miss-txt svg-bold">94.1 GB</text>

  <!-- Full GQA: 47.06 GB -> 216.5px -->
  <text x="155" y="121" text-anchor="end" font-size="11.5" class="svg-ink">KV: Full GQA</text>
  <rect x="165" y="104" width="216.5" height="24" rx="2" class="svg-active"/>
  <text x="390" y="120" font-size="11.5" class="svg-ink">47.1 GB</text>

  <!-- Gemma 3 hybrid: 8.03 GB -> 36.9px -->
  <text x="155" y="157" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">KV: Gemma 3</text>
  <rect x="165" y="140" width="36.9" height="24" rx="2" class="svg-active"/>
  <text x="210" y="156" font-size="11.5" class="svg-ink svg-bold">8.0 GB (10 global + 52 local@1024)</text>

  <!-- Axis ticks -->
  <text x="165" y="186" text-anchor="middle" font-size="11" class="svg-muted">0 GB</text>
  <text x="280" y="186" text-anchor="middle" font-size="11" class="svg-muted">25 GB</text>
  <text x="395" y="186" text-anchor="middle" font-size="11" class="svg-muted">50 GB</text>
  <text x="510" y="186" text-anchor="middle" font-size="11" class="svg-muted">75 GB</text>
  <text x="625" y="186" text-anchor="middle" font-size="11" class="svg-muted">100 GB</text>
</svg>
{{< /fig >}}

{{< question q=`DeepSeek models use Multi-head Latent Attention (MLA), which compresses each token's K and V into a single small latent vector instead of keeping 16 separate heads per layer. How does that change prompt caching economics?` >}}Smaller bytes per token mean a GPU or host DRAM pool holds many more idle prefixes before LRU eviction kicks in, and moving cached blocks off disk or RAM takes less bandwidth—which is a big reason DeepSeek can price automatic cache hits at 2%–3% of base input cost.{{< /question >}}

Every serving engine already builds a KV cache just to decode one reply. Prompt caching is what happens when the engine refuses to throw that KV cache away when the request ends.
