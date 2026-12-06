+++
title = 'Reading a prompt · LLM Prompt Caching'
navTitle = 'Reading a prompt'
chapterNo = '01'
eyebrow = 'Part 1 · Chapter 01'
part = 1
weight = 1
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/reading-a-prompt/'
description = 'Why a one-character edit near the start of a prompt invalidates everything after it.'
+++

{{< fig n="1.1" caption="Top: a generic instruction splits into subword tokens where leading spaces attach to words. Bottom: digits in a timestamp split into separate tokens, and inserting one extra space changes the IDs that follow." >}}
<svg viewBox="0 0 700 220" class="pc-svg" role="img" aria-label="Tokenizer chip strip showing subword tokens, integer IDs, and how timestamps and extra spaces alter token splits">
  <!-- Row 1: Instruction chips -->
  <text x="16" y="24" font-size="11" class="svg-muted">Instruction line -> token IDs</text>

  <rect x="16" y="34" width="44" height="40" rx="3" class="svg-cached"/>
  <text x="38" y="51" text-anchor="middle" font-size="11.5" class="svg-ink">You</text>
  <text x="38" y="67" text-anchor="middle" font-size="9.5" class="svg-muted">2675</text>

  <rect x="65" y="34" width="48" height="40" rx="3" class="svg-cached"/>
  <text x="89" y="51" text-anchor="middle" font-size="11.5" class="svg-ink">·are</text>
  <text x="89" y="67" text-anchor="middle" font-size="9.5" class="svg-muted">527</text>

  <rect x="118" y="34" width="36" height="40" rx="3" class="svg-cached"/>
  <text x="136" y="51" text-anchor="middle" font-size="11.5" class="svg-ink">·a</text>
  <text x="136" y="67" text-anchor="middle" font-size="9.5" class="svg-muted">264</text>

  <rect x="159" y="34" width="76" height="40" rx="3" class="svg-cached"/>
  <text x="197" y="51" text-anchor="middle" font-size="11.5" class="svg-ink">·coding</text>
  <text x="197" y="67" text-anchor="middle" font-size="9.5" class="svg-muted">11073</text>

  <rect x="240" y="34" width="96" height="40" rx="3" class="svg-cached"/>
  <text x="288" y="51" text-anchor="middle" font-size="11.5" class="svg-ink">·assistant</text>
  <text x="288" y="67" text-anchor="middle" font-size="9.5" class="svg-muted">18328</text>

  <rect x="341" y="34" width="30" height="40" rx="3" class="svg-cached"/>
  <text x="356" y="51" text-anchor="middle" font-size="11.5" class="svg-ink">.</text>
  <text x="356" y="67" text-anchor="middle" font-size="9.5" class="svg-muted">13</text>

  <rect x="376" y="34" width="60" height="40" rx="3" class="svg-cached"/>
  <text x="406" y="51" text-anchor="middle" font-size="11.5" class="svg-ink">·Read</text>
  <text x="406" y="67" text-anchor="middle" font-size="9.5" class="svg-muted">5869</text>

  <rect x="441" y="34" width="66" height="40" rx="3" class="svg-cached"/>
  <text x="474" y="51" text-anchor="middle" font-size="11.5" class="svg-ink">·files</text>
  <text x="474" y="67" text-anchor="middle" font-size="9.5" class="svg-muted">3626</text>

  <rect x="512" y="34" width="76" height="40" rx="3" class="svg-cached"/>
  <text x="550" y="51" text-anchor="middle" font-size="11.5" class="svg-ink">·before</text>
  <text x="550" y="67" text-anchor="middle" font-size="9.5" class="svg-muted">1603</text>

  <rect x="593" y="34" width="88" height="40" rx="3" class="svg-cached"/>
  <text x="637" y="51" text-anchor="middle" font-size="11.5" class="svg-ink">·editing.</text>
  <text x="637" y="67" text-anchor="middle" font-size="9.5" class="svg-muted">17437</text>

  <!-- Divider -->
  <line x1="16" y1="92" x2="684" y2="92" class="svg-line"/>

  <!-- Row 2: Timestamp digits split -->
  <text x="16" y="112" font-size="11" class="svg-muted">Timestamp line -> changing digits flip token IDs</text>

  <rect x="16" y="122" width="54" height="38" rx="3" class="svg-cached"/>
  <text x="43" y="139" text-anchor="middle" font-size="11" class="svg-ink">Time:</text>
  <text x="43" y="153" text-anchor="middle" font-size="9.5" class="svg-muted">4482</text>

  <rect x="75" y="122" width="56" height="38" rx="3" class="svg-cached"/>
  <text x="103" y="139" text-anchor="middle" font-size="11" class="svg-ink">·2026</text>
  <text x="103" y="153" text-anchor="middle" font-size="9.5" class="svg-muted">1049</text>

  <rect x="136" y="122" width="44" height="38" rx="3" class="svg-cached"/>
  <text x="158" y="139" text-anchor="middle" font-size="11" class="svg-ink">-08</text>
  <text x="158" y="153" text-anchor="middle" font-size="9.5" class="svg-muted">2984</text>

  <rect x="185" y="122" width="44" height="38" rx="3" class="svg-cached"/>
  <text x="207" y="139" text-anchor="middle" font-size="11" class="svg-ink">-14</text>
  <text x="207" y="153" text-anchor="middle" font-size="9.5" class="svg-muted">1240</text>

  <rect x="234" y="122" width="44" height="38" rx="3" class="svg-cached"/>
  <text x="256" y="139" text-anchor="middle" font-size="11" class="svg-ink">·14</text>
  <text x="256" y="153" text-anchor="middle" font-size="9.5" class="svg-muted">1035</text>

  <rect x="283" y="122" width="44" height="38" rx="3" class="svg-cached"/>
  <text x="305" y="139" text-anchor="middle" font-size="11" class="svg-ink">:24</text>
  <text x="305" y="153" text-anchor="middle" font-size="9.5" class="svg-muted">1842</text>

  <rect x="332" y="122" width="48" height="38" rx="3" class="svg-miss-box"/>
  <text x="356" y="139" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">:55</text>
  <text x="356" y="153" text-anchor="middle" font-size="9.5" class="svg-miss-txt">2411</text>

  <rect x="385" y="122" width="54" height="38" rx="3" class="svg-cached"/>
  <text x="412" y="139" text-anchor="middle" font-size="11" class="svg-ink">·UTC</text>
  <text x="412" y="153" text-anchor="middle" font-size="9.5" class="svg-muted">8912</text>

  <!-- Extra-space callout on the right -->
  <rect x="460" y="114" width="224" height="88" rx="3" class="svg-surface"/>
  <text x="472" y="133" font-size="11" class="svg-ink svg-bold">One extra space shifts IDs:</text>
  <text x="472" y="153" font-size="11" class="svg-muted">" files"   -> [3626]</text>
  <text x="472" y="173" font-size="11" class="svg-miss-txt">"  files"  -> [220, 3626]</text>
  <text x="472" y="191" font-size="10.5" class="svg-muted">Every later index moves +1</text>

  <text x="16" y="191" font-size="10.5" class="svg-muted">· marks a leading space merged into the subword token</text>
</svg>
{{< /fig >}}

### Text becomes tokens

Before a model runs a single multiply, a separate {{< term "tokenizer" "Gemma 3 uses a 262,144-entry SentencePiece vocabulary; GPT-4o and GPT-5 use a 200,000-entry BPE vocabulary (o200k_base)." >}} slices the prompt string into chunks called tokens and maps each chunk to an integer ID. Common English words become one ID, while rare words, punctuation, and multi-digit timestamps split into two or three IDs.

Because spaces usually merge onto the start of the following word, a single stray space or newline changes the integer sequence from that point onward. The neural network never sees your original characters—only that array of integers.

### Every note depends on what came before

Here is where the desk-and-library analogy breaks. On the desk, every note stood alone: if you rewrote Note 3, Notes 4, 5, and 6 did not care. A language model's notes do not stand alone—each token writes its note by looking back at every token before it.

Inside a decoder model, each token looks left at earlier tokens and never right at later ones. That one-way rule is called a {{< term "causal mask" "Encoders like BERT look in both directions, so adding a token at the end alters earlier states and nothing can be reused across turns." >}}. It gives us an asymmetric gift: appending new tokens at the end leaves every earlier note untouched, while editing even one token in the middle invalidates that token and everything after it.

{{< stepfig id="fig-causal-fan" n="1.2" label="Causal attention: why edits cascade rightward" steps="5" >}}
<svg viewBox="0 0 700 220" class="pc-svg" role="img" aria-label="Five-step interactive diagram showing leftward causal attention and how editing token 3 invalidates tokens 3 through 6 while editing token 6 leaves 1 through 5 valid">
  <defs>
    <marker id="m-ch1-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-ink"/>
    </marker>
    <marker id="m-ch1-miss" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-miss"/>
    </marker>
  </defs>

  <!-- Token slots x: 40, 145, 250, 355, 460, 565 (width 88, gap 17) -->
  <!-- STEP 1: Six tokens read left to right -->
  <g data-s="1">
    <text x="350" y="28" text-anchor="middle" font-size="11.5" class="svg-muted">Six prompt tokens in sequence</text>
    <rect x="40"  y="125" width="88" height="44" rx="4" class="svg-cached"/><text x="84"  y="151" text-anchor="middle" font-size="12" class="svg-ink">1: You</text>
    <rect x="145" y="125" width="88" height="44" rx="4" class="svg-cached"/><text x="189" y="151" text-anchor="middle" font-size="12" class="svg-ink">2: are</text>
    <rect x="250" y="125" width="88" height="44" rx="4" class="svg-cached"/><text x="294" y="151" text-anchor="middle" font-size="12" class="svg-ink">3: a</text>
    <rect x="355" y="125" width="88" height="44" rx="4" class="svg-cached"/><text x="399" y="151" text-anchor="middle" font-size="12" class="svg-ink">4: fast</text>
    <rect x="460" y="125" width="88" height="44" rx="4" class="svg-cached"/><text x="504" y="151" text-anchor="middle" font-size="12" class="svg-ink">5: agent</text>
    <rect x="565" y="125" width="88" height="44" rx="4" class="svg-cached"/><text x="609" y="151" text-anchor="middle" font-size="12" class="svg-ink">6: .</text>
  </g>

  <!-- STEP 2: Token 4 looks left only -->
  <g data-s="2">
    <text x="350" y="24" text-anchor="middle" font-size="11.5" class="svg-ink">Token 4 can attend to tokens 1–4; tokens 5–6 are masked out</text>
    <path d="M 399 125 Q 241 42 84 120" class="svg-line-ink" marker-end="url(#m-ch1-ink)"/>
    <path d="M 399 125 Q 294 60 189 120" class="svg-line-ink" marker-end="url(#m-ch1-ink)"/>
    <path d="M 399 125 Q 346 80 294 120" class="svg-line-ink" marker-end="url(#m-ch1-ink)"/>
    <line x1="452" y1="45" x2="452" y2="188" class="svg-line-dashed"/>
    <text x="556" y="76" text-anchor="middle" font-size="11" class="svg-muted">future masked (-inf)</text>

    <rect x="40"  y="125" width="88" height="44" rx="4" class="svg-cached"/><text x="84"  y="151" text-anchor="middle" font-size="12" class="svg-ink">1: You</text>
    <rect x="145" y="125" width="88" height="44" rx="4" class="svg-cached"/><text x="189" y="151" text-anchor="middle" font-size="12" class="svg-ink">2: are</text>
    <rect x="250" y="125" width="88" height="44" rx="4" class="svg-cached"/><text x="294" y="151" text-anchor="middle" font-size="12" class="svg-ink">3: a</text>
    <rect x="355" y="125" width="88" height="44" rx="4" class="svg-active"/><text x="399" y="151" text-anchor="middle" font-size="12" class="svg-ink svg-bold">4: fast</text>
    <rect x="460" y="125" width="88" height="44" rx="4" class="svg-cached svg-dim"/><text x="504" y="151" text-anchor="middle" font-size="12" class="svg-muted">5: agent</text>
    <rect x="565" y="125" width="88" height="44" rx="4" class="svg-cached svg-dim"/><text x="609" y="151" text-anchor="middle" font-size="12" class="svg-muted">6: .</text>
  </g>

  <!-- STEP 3: Dependency chains -->
  <g data-s="3">
    <text x="350" y="24" text-anchor="middle" font-size="11.5" class="svg-ink">Each stored note is a function of the full prefix ending at that token</text>
    <rect x="40"  y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="84"  y="138" text-anchor="middle" font-size="12" class="svg-ink">1: You</text>
    <rect x="145" y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="189" y="138" text-anchor="middle" font-size="12" class="svg-ink">2: are</text>
    <rect x="250" y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="294" y="138" text-anchor="middle" font-size="12" class="svg-ink">3: a</text>
    <rect x="355" y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="399" y="138" text-anchor="middle" font-size="12" class="svg-ink">4: fast</text>
    <rect x="460" y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="504" y="138" text-anchor="middle" font-size="12" class="svg-ink">5: agent</text>
    <rect x="565" y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="609" y="138" text-anchor="middle" font-size="12" class="svg-ink">6: .</text>

    <text x="84"  y="176" text-anchor="middle" font-size="10.5" class="svg-muted">f(1)</text>
    <text x="189" y="176" text-anchor="middle" font-size="10.5" class="svg-muted">f(1..2)</text>
    <text x="294" y="176" text-anchor="middle" font-size="10.5" class="svg-muted">f(1..3)</text>
    <text x="399" y="176" text-anchor="middle" font-size="10.5" class="svg-muted">f(1..4)</text>
    <text x="504" y="176" text-anchor="middle" font-size="10.5" class="svg-muted">f(1..5)</text>
    <text x="609" y="176" text-anchor="middle" font-size="10.5" class="svg-muted">f(1..6)</text>
  </g>

  <!-- STEP 4: Mutate token 3 -> 3..6 miss-red, 1..2 stay valid -->
  <g data-s="4">
    <text x="350" y="24" text-anchor="middle" font-size="11.5" class="svg-miss-txt svg-bold">Edit token 3 ("a" -> "the"): tokens 3–6 all invalidate</text>
    <path d="M 294 112 Q 346 58 399 107" class="svg-accent-stroke" marker-end="url(#m-ch1-miss)"/>
    <path d="M 294 112 Q 399 44 504 107" class="svg-accent-stroke" marker-end="url(#m-ch1-miss)"/>
    <path d="M 294 112 Q 451 32 609 107" class="svg-accent-stroke" marker-end="url(#m-ch1-miss)"/>

    <rect x="40"  y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="84"  y="138" text-anchor="middle" font-size="12" class="svg-ink">1: You</text>
    <rect x="145" y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="189" y="138" text-anchor="middle" font-size="12" class="svg-ink">2: are</text>
    <rect x="250" y="112" width="88" height="44" rx="4" class="svg-miss-solid"/><text x="294" y="138" text-anchor="middle" font-size="12" class="svg-miss-txt svg-bold">3: the</text>
    <rect x="355" y="112" width="88" height="44" rx="4" class="svg-miss-box"/><text x="399" y="138" text-anchor="middle" font-size="12" class="svg-miss-txt">4: fast</text>
    <rect x="460" y="112" width="88" height="44" rx="4" class="svg-miss-box"/><text x="504" y="138" text-anchor="middle" font-size="12" class="svg-miss-txt">5: agent</text>
    <rect x="565" y="112" width="88" height="44" rx="4" class="svg-miss-box"/><text x="609" y="138" text-anchor="middle" font-size="12" class="svg-miss-txt">6: .</text>

    <text x="136" y="180" text-anchor="middle" font-size="11" class="svg-ink">Valid (reused)</text>
    <text x="451" y="180" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">Invalidated (must recompute)</text>
  </g>

  <!-- STEP 5: Mutate token 6 -> 1..5 stay valid -->
  <g data-s="5">
    <text x="350" y="24" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">Edit token 6 only ("." -> "!"): tokens 1–5 stay cached</text>
    <rect x="40"  y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="84"  y="138" text-anchor="middle" font-size="12" class="svg-ink">1: You</text>
    <rect x="145" y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="189" y="138" text-anchor="middle" font-size="12" class="svg-ink">2: are</text>
    <rect x="250" y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="294" y="138" text-anchor="middle" font-size="12" class="svg-ink">3: a</text>
    <rect x="355" y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="399" y="138" text-anchor="middle" font-size="12" class="svg-ink">4: fast</text>
    <rect x="460" y="112" width="88" height="44" rx="4" class="svg-cached"/><text x="504" y="138" text-anchor="middle" font-size="12" class="svg-ink">5: agent</text>
    <rect x="565" y="112" width="88" height="44" rx="4" class="svg-active"/><text x="609" y="138" text-anchor="middle" font-size="12" class="svg-ink svg-bold">6: !</text>

    <text x="294" y="180" text-anchor="middle" font-size="11" class="svg-ink">5 of 6 notes reused verbatim</text>
    <text x="609" y="180" text-anchor="middle" font-size="11" class="svg-ink svg-bold">1 recomputed</text>
  </g>
</svg>
<div class="stepfig-captions">
  <p data-cap="1"><span class="lf-step-name">Six tokens in order</span> The model reads the token sequence left to right and builds internal state at every position.</p>
  <p data-cap="2"><span class="lf-step-name">Leftward attention only</span> When computing token 4, the model reads tokens 1 through 4 and masks out tokens 5 and 6 with negative infinity.</p>
  <p data-cap="3"><span class="lf-step-name">Prefix dependence</span> Because every token looks back, note <em>k</em> depends on the exact sequence of tokens <code>1..k</code>.</p>
  <p data-cap="4"><span class="lf-step-name">An early edit cascades</span> Changing token 3 changes note 3, which changes every downstream note that reads from token 3 (4, 5, and 6). Only tokens 1 and 2 remain valid.</p>
  <p data-cap="5"><span class="lf-step-name">A tail edit stays local</span> Changing token 6 touches none of the earlier tokens because none of them ever looked forward to position 6.</p>
</div>
{{< /stepfig >}}

You can see that one-way wall in six lines of Google's public Gemma PyTorch reference implementation ([`google/gemma_pytorch@014acb7ac456`, `gemma/model.py#L669-L675`](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/model.py#L669-L675)):

```python
mask_tensor = torch.full((1, 1, max_seq_len, max_seq_len),
                             -2.3819763e38).to(torch.float)
mask_tensor = torch.triu(mask_tensor, diagonal=1).to(device)
local_mask_tensor = mask_tensor + torch.tril(
        torch.full((1, 1, max_seq_len, max_seq_len), -2.3819763e38, device=device),
        diagonal=-self.config.sliding_window_size,
    ) if self.config.sliding_window_size else None
```

Line 671 (`torch.triu(mask_tensor, diagonal=1)`) does the work: every cell strictly above the diagonal—meaning every future token `j > i`—receives `-2.38e38`, so softmax zeroes out its weight.

### Two phases: prefill and decode

Every LLM request splits into two distinct phases. First comes {{< term "prefill" "Prefill is compute-bound: GPUs multiply large token matrices in parallel and hit high tensor-core utilization, which is why prompt caching primarily saves FLOPs and time-to-first-token." >}}, where the model reads all uncached prompt tokens in one wide parallel forward pass and produces the first output token.

Second comes {{< term "decode" "Decode is memory-bandwidth-bound: generating one token requires loading all model weights plus the entire KV cache from GPU HBM for a single vector-matrix step." >}}, where the model appends one token at a time in a serial loop because token `t + 1` cannot start until token `t` is sampled. In our 81-turn OpenCode trace, prompts averaged **117,993** tokens while replies averaged **191** tokens (618× shorter).

{{< fig n="1.3" caption="Prefill processes thousands of prompt tokens together in one parallel pass. Decode generates output tokens one by one in sequence; on Turn 1 of our trace, 12,466 prompt tokens produced 99 output tokens." >}}
<svg viewBox="0 0 700 185" class="pc-svg" role="img" aria-label="Diagram contrasting wide parallel prefill over prompt tokens with sequential one-by-one decode steps">
  <defs>
    <marker id="m-ch1-p-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-ink"/>
    </marker>
    <marker id="m-ch1-p-miss" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-miss"/>
    </marker>
  </defs>

  <!-- Prefill panel -->
  <rect x="16" y="18" width="320" height="148" rx="4" class="svg-surface"/>
  <text x="32" y="40" font-size="12" class="svg-ink svg-bold">1. PREFILL (parallel)</text>
  <text x="32" y="57" font-size="10.5" class="svg-muted">Trace Turn 1: 12,466 tokens (avg 117,993)</text>

  <rect x="32" y="72" width="288" height="32" rx="3" class="svg-active"/>
  <text x="176" y="92" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">All uncached prompt tokens at once</text>
  <!-- Parallel down arrows -->
  <line x1="76"  y1="104" x2="76"  y2="124" class="svg-line-ink" marker-end="url(#m-ch1-p-ink)"/>
  <line x1="142" y1="104" x2="142" y2="124" class="svg-line-ink" marker-end="url(#m-ch1-p-ink)"/>
  <line x1="208" y1="104" x2="208" y2="124" class="svg-line-ink" marker-end="url(#m-ch1-p-ink)"/>
  <line x1="274" y1="104" x2="274" y2="124" class="svg-line-ink" marker-end="url(#m-ch1-p-ink)"/>
  <rect x="32" y="128" width="288" height="24" rx="2" class="svg-cached"/>
  <text x="176" y="144" text-anchor="middle" font-size="11" class="svg-ink">Writes KV cache + emits 1st token</text>

  <!-- Bridge arrow -->
  <line x1="336" y1="92" x2="362" y2="92" class="svg-line-ink" marker-end="url(#m-ch1-p-ink)"/>

  <!-- Decode panel -->
  <rect x="366" y="18" width="318" height="148" rx="4" class="svg-surface"/>
  <text x="382" y="40" font-size="12" class="svg-ink svg-bold">2. DECODE (sequential)</text>
  <text x="382" y="57" font-size="10.5" class="svg-muted">Trace Turn 1: 99 tokens (avg 191)</text>

  <rect x="382" y="76" width="52" height="30" rx="3" class="svg-active"/>
  <text x="408" y="95" text-anchor="middle" font-size="11" class="svg-ink">out 1</text>
  <line x1="434" y1="91" x2="452" y2="91" class="svg-line-ink" marker-end="url(#m-ch1-p-ink)"/>

  <rect x="456" y="76" width="52" height="30" rx="3" class="svg-active"/>
  <text x="482" y="95" text-anchor="middle" font-size="11" class="svg-ink">out 2</text>
  <line x1="508" y1="91" x2="526" y2="91" class="svg-line-ink" marker-end="url(#m-ch1-p-ink)"/>

  <rect x="530" y="76" width="52" height="30" rx="3" class="svg-active"/>
  <text x="556" y="95" text-anchor="middle" font-size="11" class="svg-ink">out 3</text>
  <line x1="582" y1="91" x2="600" y2="91" class="svg-line-ink" marker-end="url(#m-ch1-p-ink)"/>

  <rect x="604" y="76" width="64" height="30" rx="3" class="svg-cached"/>
  <text x="636" y="95" text-anchor="middle" font-size="11" class="svg-muted">... 99</text>

  <text x="525" y="142" text-anchor="middle" font-size="11" class="svg-muted">One forward pass per output token</text>
</svg>
{{< /fig >}}

{{< question q=`You fix a one-character typo in the last sentence of a 50,000-token system prompt, leaving the 20,000 tokens of conversation history after it unchanged. Roughly how many tokens must recompute?` >}}About <strong>20,000 tokens</strong>. Everything before the typo stays valid because earlier tokens never look forward. The edited token and the entire 20,000-token history after it must recompute.{{< /question >}}

We have been calling what the model stores at each token a "note." Next, let's open that note and see the exact numbers sitting inside GPU memory.
