+++
date = '2026-12-04T22:00:00+05:30'
draft = false
title = 'LLM Prompt Caching: From Token Mechanics to Agent Harnesses'
summary = 'How language models reuse prompt state across turns, where prefix caches break in production fleets, and how OpenCode, Codex, pi, and DSH protect or invalidate the cache.'
tags = ["llm", "prompt-caching", "kv-cache", "agents", "systems"]
layout = 'longform'
shortTitle = 'LLM Prompt Caching'
chapterSection = '/posts/llm-prompt-caching-chapters'
navTitle = 'Caching basics'
chapterNo = '00'
eyebrow = 'Part 1 · Chapter 00'
part = 1
[cover]
  image = "images/sisyphus.jpg"
  alt = "Titian, Sisyphus (1548–1549), Museo del Prado"
+++

In one 81-turn OpenCode coding session on `deepseek-v4-flash` (via `opencode-go`), the harness sent **9,557,467** input tokens to the model. Only **268,123** of those tokens—2.81%—were processed fresh. The other **9,289,344** tokens (97.19%) came straight out of the prompt cache.

One pause overnight told the rest of the story. After Turn 40, the session sat idle for 13 hours and 24 minutes. When Turn 41 fired, the cache had expired, and all **92,655** prompt tokens ran cold. That single turn accounted for **34.6%** of every uncached input token in the entire 81-turn session.

Prompt caching is what separates a cheap multi-hour coding agent from one that burns ten to fifty times the budget doing the same arithmetic over and over. To design around it, you need two halves of the picture: what the model and serving fleet do with your tokens (Part 1), and how real agent harnesses keep or break that shared prefix ([Part 2](/posts/llm-prompt-caching/rule-1-fixed-start/)).

{{< chapter-opener eyebrow="Part 1 · Chapter 00" >}}Caching basics{{< /chapter-opener >}}

{{< fig n="0.1" caption="Turn 1 processes all 12,466 tokens cold. Turn 2 reuses 12,544 cached tokens and computes only the 6,079 uncached tail tokens. By Turn 40, 99.8% of the 92,047-token prompt comes from cache. After a 13h 24m idle gap, Turn 41 misses completely." >}}
<svg viewBox="0 26 700 208" class="pc-svg" role="img" aria-label="Shared-scale horizontal token bars comparing Turn 1, Turn 2, Turn 40, and Turn 41 from the 81-turn OpenCode trace">
  <!-- Grid & scale: 0 to 100k mapped from x=90 to x=640 (550px = 100,000 tokens -> 5.5px per 1k) -->
  <line x1="90" y1="30" x2="90" y2="205" class="svg-line"/>
  <line x1="227.5" y1="30" x2="227.5" y2="205" class="svg-grid"/>
  <line x1="365" y1="30" x2="365" y2="205" class="svg-grid"/>
  <line x1="502.5" y1="30" x2="502.5" y2="205" class="svg-grid"/>
  <line x1="640" y1="30" x2="640" y2="205" class="svg-grid"/>


  <!-- Turn 1: 12,466 cold -> width 68.6 -->
  <text x="80" y="60" text-anchor="end" font-size="12" class="svg-ink svg-bold">Turn 1</text>
  <rect x="90" y="42" width="68.6" height="26" rx="2" class="svg-miss-box"/>
  <text x="168" y="59" font-size="11" class="svg-miss-txt">12,466 cold (0% cached)</text>

  <!-- Turn 2: 12,544 cached (69.0) + 6,079 new (33.4) = 102.4 -->
  <text x="80" y="102" text-anchor="end" font-size="12" class="svg-ink svg-bold">Turn 2</text>
  <rect x="90" y="84" width="69.0" height="26" rx="2" class="svg-cached"/>
  <rect x="159.0" y="84" width="33.4" height="26" rx="2" class="svg-active"/>
  <text x="202" y="101" font-size="11" class="svg-ink">12,544 cached + 6,079 new (67.4%)</text>

  <!-- Turn 40: 91,904 cached (505.5) + 143 new (min 3px visual sliver) -->
  <text x="80" y="146" text-anchor="end" font-size="12" class="svg-ink svg-bold">Turn 40</text>
  <rect x="90" y="128" width="505.5" height="26" rx="2" class="svg-cached"/>
  <rect x="595.5" y="128" width="3.0" height="26" rx="1" class="svg-active"/>
  <text x="342" y="145" text-anchor="middle" font-size="11" class="svg-ink">91,904 cached (99.8%)</text>
  <line x1="597" y1="128" x2="597" y2="117" class="svg-line-ink"/>
  <text x="597" y="113" text-anchor="middle" font-size="10.5" class="svg-ink">+143 new</text>

  <!-- Turn 41: 92,655 cold (509.6) after 13h 24m -->
  <text x="80" y="190" text-anchor="end" font-size="12" class="svg-ink svg-bold">Turn 41</text>
  <rect x="90" y="172" width="509.6" height="26" rx="2" class="svg-miss-box"/>
  <text x="345" y="189" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">92,655 cold after 13h 24m pause (0% cached)</text>

  <!-- Axis ticks -->
  <text x="90" y="223" text-anchor="middle" font-size="11" class="svg-muted">0</text>
  <text x="227.5" y="223" text-anchor="middle" font-size="11" class="svg-muted">25k</text>
  <text x="365" y="223" text-anchor="middle" font-size="11" class="svg-muted">50k</text>
  <text x="502.5" y="223" text-anchor="middle" font-size="11" class="svg-muted">75k</text>
  <text x="640" y="223" text-anchor="middle" font-size="11" class="svg-muted">100k tokens</text>
</svg>
{{< /fig >}}

### Why this post

An LLM API is stateless. Every time a coding agent sends Turn 40, the harness resends the entire system prompt, every tool schema, and the full conversation history from Turn 1 onward. By Turn 81 of our OpenCode trace, a single request carried **218,985** input tokens just to generate **437** output tokens.

Without caching, you pay the full compute and billing price to reread that growing history on every step. Across 81 turns, our trace would have processed 9.56 million fresh input tokens instead of 268 thousand. Understanding how the model avoids repeating that work starts with a simpler picture than neural networks.

### A desk and a library

Imagine you are writing a report. Behind you stands a huge library (slow to walk to, huge capacity). In front of you sits a small desk (instant to read from, room for only a few notebooks).

Every time you need a fact, you check the desk first. If the notebook is there, you read it in a second—a **hit**. If it is not there, you walk to the library, look it up, write a copy onto a fresh page, and leave it on the desk—a **miss**.

{{< stepfig id="fig-desk-library" n="0.2" label="The desk-and-library mental model" steps="6" >}}
<svg viewBox="0 0 700 220" class="pc-svg" role="img" aria-label="Six-step diagram showing cache lookup, miss, write, hit, LRU eviction, and TTL expiry using a desk and library">
  <defs>
    <marker id="m-ch0-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-ink"/>
    </marker>
    <marker id="m-ch0-miss" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-miss"/>
    </marker>
  </defs>

  <!-- Static zones: Request, Desk (Cache), Library (Recompute) -->
  <rect x="20" y="34" width="130" height="148" rx="4" class="svg-surface"/>
  <text x="85" y="54" text-anchor="middle" font-size="12" class="svg-ink svg-bold">REQUEST</text>

  <rect x="210" y="20" width="230" height="176" rx="4" class="svg-surface"/>
  <text x="325" y="40" text-anchor="middle" font-size="12" class="svg-ink svg-bold">DESK (FAST CACHE)</text>
  <text x="325" y="55" text-anchor="middle" font-size="10.5" class="svg-muted">3 slots max</text>

  <rect x="510" y="34" width="170" height="148" rx="4" class="svg-surface"/>
  <text x="595" y="54" text-anchor="middle" font-size="12" class="svg-ink svg-bold">LIBRARY</text>
  <text x="595" y="69" text-anchor="middle" font-size="10.5" class="svg-muted">slow recompute</text>
  <!-- Bookshelves -->
  <g data-s="1,3,4,5,6">
    <rect x="530" y="84" width="130" height="22" rx="2" class="svg-cached"/>
    <text x="595" y="99" text-anchor="middle" font-size="11" class="svg-muted">Note A, B, C, D...</text>
  </g>
  <rect x="530" y="114" width="130" height="22" rx="2" class="svg-cached"/>
  <text x="595" y="129" text-anchor="middle" font-size="11" class="svg-muted">Full source text</text>
  <rect x="530" y="144" width="130" height="22" rx="2" class="svg-cached"/>
  <text x="595" y="159" text-anchor="middle" font-size="11" class="svg-muted">Always available</text>

  <!-- Empty slots baseline on desk -->
  <rect x="230" y="68" width="190" height="32" rx="3" class="svg-line-dashed"/>
  <rect x="230" y="108" width="190" height="32" rx="3" class="svg-line-dashed"/>
  <rect x="230" y="148" width="190" height="32" rx="3" class="svg-line-dashed"/>

  <!-- STEP 1: Look on desk -->
  <g data-s="1">
    <rect x="36" y="88" width="98" height="36" rx="3" class="svg-active"/>
    <text x="85" y="110" text-anchor="middle" font-size="12" class="svg-ink svg-bold">Need A</text>
    <line x1="134" y1="106" x2="222" y2="106" class="svg-line-ink" marker-end="url(#m-ch0-ink)"/>
    <text x="178" y="98" text-anchor="middle" font-size="10.5" class="svg-muted">lookup</text>
    <text x="325" y="88" text-anchor="middle" font-size="11" class="svg-muted">empty</text>
    <text x="325" y="128" text-anchor="middle" font-size="11" class="svg-muted">empty</text>
    <text x="325" y="168" text-anchor="middle" font-size="11" class="svg-muted">empty</text>
  </g>

  <!-- STEP 2: Miss -> walk to library -->
  <g data-s="2">
    <rect x="36" y="88" width="98" height="36" rx="3" class="svg-miss-box"/>
    <text x="85" y="110" text-anchor="middle" font-size="12" class="svg-miss-txt svg-bold">Need A</text>
    <text x="325" y="88" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">MISS (not on desk)</text>
    <path d="M 426 106 L 522 106" class="svg-accent-stroke" marker-end="url(#m-ch0-miss)"/>
    <text x="475" y="96" text-anchor="middle" font-size="10.5" class="svg-miss-txt">slow walk</text>
    <rect x="530" y="84" width="130" height="22" rx="2" class="svg-miss-solid"/>
    <text x="595" y="99" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">Compute Note A</text>
  </g>

  <!-- STEP 3: Store note on desk -->
  <g data-s="3">
    <rect x="36" y="88" width="98" height="36" rx="3" class="svg-active"/>
    <text x="85" y="110" text-anchor="middle" font-size="12" class="svg-ink">Done A</text>
    <rect x="230" y="68" width="190" height="32" rx="3" class="svg-active"/>
    <text x="325" y="88" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">Note A (stored)</text>
    <path d="M 526 95 L 428 84" class="svg-line-ink" marker-end="url(#m-ch0-ink)"/>
    <text x="476" y="80" text-anchor="middle" font-size="10.5" class="svg-ink">save copy</text>
  </g>

  <!-- STEP 4: Hit -->
  <g data-s="4">
    <rect x="36" y="88" width="98" height="36" rx="3" class="svg-active"/>
    <text x="85" y="110" text-anchor="middle" font-size="12" class="svg-ink svg-bold">Need A</text>
    <rect x="230" y="68" width="190" height="32" rx="3" class="svg-cached"/>
    <text x="325" y="88" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">Note A  [HIT]</text>
    <line x1="134" y1="100" x2="224" y2="86" class="svg-line-ink" marker-end="url(#m-ch0-ink)"/>
    <text x="178" y="82" text-anchor="middle" font-size="10.5" class="svg-ink">instant</text>
    <text x="475" y="110" text-anchor="middle" font-size="10.5" class="svg-muted">skipped</text>
  </g>

  <!-- STEP 5: Desk full -> LRU eviction -->
  <g data-s="5">
    <rect x="36" y="88" width="98" height="36" rx="3" class="svg-active"/>
    <text x="85" y="110" text-anchor="middle" font-size="12" class="svg-ink svg-bold">Need D</text>
    <rect x="230" y="68" width="190" height="32" rx="3" class="svg-miss-box"/>
    <text x="325" y="88" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">Note A  [EVICT LRU]</text>
    <rect x="230" y="108" width="190" height="32" rx="3" class="svg-cached"/>
    <text x="325" y="128" text-anchor="middle" font-size="11" class="svg-ink">Note B (recent)</text>
    <rect x="230" y="148" width="190" height="32" rx="3" class="svg-cached"/>
    <text x="325" y="168" text-anchor="middle" font-size="11" class="svg-ink">Note C (newest)</text>
    <text x="475" y="88" text-anchor="middle" font-size="10.5" class="svg-miss-txt">oldest out</text>
  </g>

  <!-- STEP 6: Time passes -> TTL expiry -->
  <g data-s="6">
    <rect x="36" y="88" width="98" height="36" rx="3" class="svg-miss-box"/>
    <text x="85" y="110" text-anchor="middle" font-size="12" class="svg-miss-txt svg-bold">+13h 24m</text>
    <rect x="230" y="68" width="190" height="32" rx="3" class="svg-miss-box"/>
    <text x="325" y="88" text-anchor="middle" font-size="11" class="svg-miss-txt">Note D  [EXPIRED]</text>
    <rect x="230" y="108" width="190" height="32" rx="3" class="svg-miss-box"/>
    <text x="325" y="128" text-anchor="middle" font-size="11" class="svg-miss-txt">Note B  [EXPIRED]</text>
    <rect x="230" y="148" width="190" height="32" rx="3" class="svg-miss-box"/>
    <text x="325" y="168" text-anchor="middle" font-size="11" class="svg-miss-txt">Note C  [EXPIRED]</text>
    <text x="475" y="126" text-anchor="middle" font-size="10.5" class="svg-miss-txt">TTL swept</text>
  </g>
</svg>
<div class="stepfig-captions">
  <p data-cap="1"><span class="lf-step-name">Look on the desk</span> A new request arrives needing Note A, so the system checks its fast local cache first.</p>
  <p data-cap="2"><span class="lf-step-name">Miss</span> Note A is not on the desk, so the system pays the full cost to walk to the library and compute it from scratch.</p>
  <p data-cap="3"><span class="lf-step-name">Store the note</span> While returning the answer, the system leaves a copy of Note A in an open slot on the desk.</p>
  <p data-cap="4"><span class="lf-step-name">Hit</span> The next request needs Note A again. It reads straight off the desk and skips the library completely.</p>
  <p data-cap="5"><span class="lf-step-name">Desk full (eviction)</span> When Note D arrives and all three slots are full, the oldest unused page (Note A) gets pushed off to make room.</p>
  <p data-cap="6"><span class="lf-step-name">Time passes (expiry)</span> Even if nobody needs the slot, a cleanup timer sweeps untouched pages once their lifetime runs out.</p>
</div>
{{< /stepfig >}}

### Why not keep everything?

Two hard limits stop any cache from holding data forever. First, fast memory is small and expensive: a GPU has tens of gigabytes of high-bandwidth memory shared across hundreds of concurrent users. When space runs out, an {{< term "LRU eviction" "Least Recently Used drops the entry with the oldest last-access timestamp, not the oldest creation time; active sessions survive while quiet ones leave first." >}} policy pushes out idle entries.

Second, providers set an explicit {{< term "TTL" "Time-to-live timers typically reset on every cache read, so an active agent can keep a 5-minute entry alive for hours without paying another write." >}} so abandoned sessions release memory cleanly. Wait longer than that clock—like the 13 hours between Turn 40 and Turn 41 in our OpenCode trace—and the entry is gone even if the server was idle.

### Where the cost goes

Cache hit rates fool people because the price gap between a hit and a miss is lopsided. On most major providers, a cache miss costs **10×** as much per input token as a cache read (and on DeepSeek Flash off-peak, `$0.15` vs `$0.003` per million tokens—a **50×** gap).

At a 10× ratio, dropping from a 99% hit rate to a 90% hit rate does not raise your input bill by 9%. It raises your input bill by **74%**, from `0.109×` to `0.190×` of base price. At 90% hit rate, the 10% of tokens that miss make up more than half the entire input bill.

{{< fig n="0.3" caption="At 90% hit rate, the 10% miss sliver costs more than the 90% that hit (0.100x vs 0.090x). Pushing from 90% to 99% cuts average input spend by 43%." >}}
<svg viewBox="0 0 700 205" class="pc-svg" role="img" aria-label="Stacked horizontal bar chart comparing average input cost per token at 90%, 95%, and 99% cache hit rates when a miss costs 10x a hit">
  <!-- Scale: 0.00x to 0.22x -> x=110 to x=620 (510px = 0.22 -> 2318.18 px per 1.0x) -->
  <line x1="110" y1="32" x2="110" y2="168" class="svg-line"/>
  <line x1="225.9" y1="32" x2="225.9" y2="168" class="svg-grid"/>
  <line x1="341.8" y1="32" x2="341.8" y2="168" class="svg-grid"/>
  <line x1="457.7" y1="32" x2="457.7" y2="168" class="svg-grid"/>
  <line x1="573.6" y1="32" x2="573.6" y2="168" class="svg-grid"/>

  <!-- Legend -->
  <rect x="110" y="8" width="12" height="12" rx="2" class="svg-cached"/>
  <text x="128" y="18" font-size="11" class="svg-ink">Cost from hits (0.1x)</text>
  <rect x="295" y="8" width="12" height="12" rx="2" class="svg-miss-box"/>
  <text x="313" y="18" font-size="11" class="svg-miss-txt">Cost from misses (1.0x)</text>

  <!-- 90% hit rate: hit=0.090 (208.6px), miss=0.100 (231.8px), total=0.190 (440.5px) -->
  <text x="100" y="64" text-anchor="end" font-size="12" class="svg-ink svg-bold">90% hit</text>
  <rect x="110" y="44" width="208.6" height="30" rx="2" class="svg-cached"/>
  <text x="214" y="63" text-anchor="middle" font-size="11" class="svg-ink">0.090x</text>
  <rect x="318.6" y="44" width="231.8" height="30" rx="2" class="svg-miss-box"/>
  <text x="434.5" y="63" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">0.100x (52.6%)</text>
  <text x="560" y="63" font-size="11.5" class="svg-ink svg-bold">0.190x</text>

  <!-- 95% hit rate: hit=0.095 (220.2px), miss=0.050 (115.9px), total=0.145 (336.1px) -->
  <text x="100" y="108" text-anchor="end" font-size="12" class="svg-ink svg-bold">95% hit</text>
  <rect x="110" y="88" width="220.2" height="30" rx="2" class="svg-cached"/>
  <text x="220" y="107" text-anchor="middle" font-size="11" class="svg-ink">0.095x</text>
  <rect x="330.2" y="88" width="115.9" height="30" rx="2" class="svg-miss-box"/>
  <text x="388" y="107" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">0.050x</text>
  <text x="456" y="107" font-size="11.5" class="svg-ink svg-bold">0.145x (34.5% miss)</text>

  <!-- 99% hit rate: hit=0.099 (229.5px), miss=0.010 (23.2px), total=0.109 (252.7px) -->
  <text x="100" y="152" text-anchor="end" font-size="12" class="svg-ink svg-bold">99% hit</text>
  <rect x="110" y="132" width="229.5" height="30" rx="2" class="svg-cached"/>
  <text x="224" y="151" text-anchor="middle" font-size="11" class="svg-ink">0.099x</text>
  <rect x="339.5" y="132" width="23.2" height="30" rx="2" class="svg-miss-box"/>
  <text x="374" y="151" font-size="11.5" class="svg-ink svg-bold">0.109x (0.010x miss, 9.2%)</text>

  <!-- Axis ticks -->
  <text x="110" y="186" text-anchor="middle" font-size="11" class="svg-muted">0.00x</text>
  <text x="225.9" y="186" text-anchor="middle" font-size="11" class="svg-muted">0.05x</text>
  <text x="341.8" y="186" text-anchor="middle" font-size="11" class="svg-muted">0.10x</text>
  <text x="457.7" y="186" text-anchor="middle" font-size="11" class="svg-muted">0.15x</text>
  <text x="573.6" y="186" text-anchor="middle" font-size="11" class="svg-muted">0.20x base</text>
</svg>
{{< /fig >}}

Check our real OpenCode trace against DeepSeek Flash's off-peak rates (`$0.15`/M uncached vs `$0.003`/M cached). Even at **97.19%** cached tokens, the 9.29 million cache reads cost `$0.0279`, while the tiny 2.81% of misses cost `$0.0402`—**59.1%** of the input bill. Turn 41 alone cost `$0.0139`, half as much as all 9.29 million cached tokens combined.

{{< question q=`Your agent averages a 96% cache hit rate on a provider where misses cost 10× hits. A teammate introduces a small bug that drops the hit rate by 4 percentage points (to 92%). By roughly what percentage does your input token bill increase?` >}}About <strong>26.5%</strong>. At 96%, average cost is <code>0.96 × 0.1 + 0.04 × 1.0 = 0.136×</code>. At 92%, it jumps to <code>0.92 × 0.1 + 0.08 × 1.0 = 0.172×</code>. Four points of hit rate added more than a quarter to the bill.{{< /question >}}

So far the desk-and-library model explains why hits matter and why caches expire. To see why a tiny edit on line 1 ruins a 90,000-token cache, we have to look at how a language model actually reads text.
