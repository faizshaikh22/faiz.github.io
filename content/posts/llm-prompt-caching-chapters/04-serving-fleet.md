+++
title = 'The serving fleet · LLM Prompt Caching'
navTitle = 'The serving fleet'
chapterNo = '04'
eyebrow = 'Part 1 · Chapter 04'
part = 1
weight = 4
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/serving-fleet/'
description = 'Memory tiers, eviction, and the router that decides whether an identical prompt still hits.'
+++

{{< stepfig id="fig-memory-tiers" n="4.1" label="Hierarchical KV storage: demote on pressure, onboard on hit" steps="4" >}}
<svg viewBox="0 0 700 160" class="pc-svg" role="img" aria-label="Four-step diagram of GPU HBM, host DRAM, peer DRAM or local NVMe SSD, and distributed KV storage tiers showing demotion and onboarding">
  <defs>
    <marker id="m-ch4-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-ink"/>
    </marker>
    <marker id="m-ch4-miss" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-miss"/>
    </marker>
  </defs>

  <!-- 4 Tier Boxes: x=18, 190, 362, 534 (w=148, gap=24) -->
  <rect x="18"  y="42" width="148" height="106" rx="4" class="svg-surface"/>
  <text x="92"  y="62" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">GPU HBM (G1)</text>
  <text x="92"  y="78" text-anchor="middle" font-size="10" class="svg-muted">~80–192 GB / GPU</text>
  <text x="92"  y="93" text-anchor="middle" font-size="10" class="svg-muted">3–8 TB/s</text>

  <rect x="190" y="42" width="148" height="106" rx="4" class="svg-surface"/>
  <text x="264" y="62" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">Host DRAM (G2)</text>
  <text x="264" y="78" text-anchor="middle" font-size="10" class="svg-muted">1–2 TB / node</text>
  <text x="264" y="93" text-anchor="middle" font-size="10" class="svg-muted">PCIe / NVLink</text>

  <rect x="362" y="42" width="148" height="106" rx="4" class="svg-surface"/>
  <text x="436" y="62" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">NVMe / Peer (G3)</text>
  <text x="436" y="78" text-anchor="middle" font-size="10" class="svg-muted">10–30 TB local</text>
  <text x="436" y="93" text-anchor="middle" font-size="10" class="svg-muted">RDMA / Gen5 SSD</text>

  <rect x="534" y="42" width="148" height="106" rx="4" class="svg-surface"/>
  <text x="608" y="62" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">Cluster KV (G4)</text>
  <text x="608" y="78" text-anchor="middle" font-size="10" class="svg-muted">Shared pool</text>
  <text x="608" y="93" text-anchor="middle" font-size="10" class="svg-muted">Hours–days</text>

  <!-- Step 1: Hot prefix in HBM -->
  <g data-s="1">
    <rect x="30" y="108" width="124" height="28" rx="3" class="svg-active"/>
    <text x="92" y="126" text-anchor="middle" font-size="10.5" class="svg-ink svg-bold">Prefix (91.9k)</text>
  </g>

  <!-- Step 2: HBM pressure -> demote to DRAM -->
  <g data-s="2">
    <rect x="30" y="108" width="124" height="28" rx="3" class="svg-cached"/>
    <text x="92" y="126" text-anchor="middle" font-size="10.5" class="svg-muted">other users</text>
    <rect x="202" y="108" width="124" height="28" rx="3" class="svg-active"/>
    <text x="264" y="126" text-anchor="middle" font-size="10.5" class="svg-ink svg-bold">Prefix (91.9k)</text>
    <line x1="156" y1="122" x2="196" y2="122" class="svg-line-ink" marker-end="url(#m-ch4-ink)"/>
    <text x="176" y="28" text-anchor="middle" font-size="10.5" class="svg-muted">write-back demotion</text>
  </g>

  <!-- Step 3: Longer idle -> spill to NVMe / Cluster -->
  <g data-s="3">
    <rect x="202" y="108" width="124" height="28" rx="3" class="svg-cached"/>
    <text x="264" y="126" text-anchor="middle" font-size="10.5" class="svg-muted">newer sessions</text>
    <rect x="374" y="108" width="124" height="28" rx="3" class="svg-active"/>
    <text x="436" y="126" text-anchor="middle" font-size="10.5" class="svg-ink svg-bold">Prefix (91.9k)</text>
    <line x1="328" y1="122" x2="368" y2="122" class="svg-line-ink" marker-end="url(#m-ch4-ink)"/>
    <line x1="500" y1="122" x2="540" y2="122" class="svg-line-dashed" marker-end="url(#m-ch4-ink)"/>
  </g>

  <!-- Step 4: Next turn onboards back to GPU -->
  <g data-s="4">
    <rect x="30" y="108" width="124" height="28" rx="3" class="svg-active"/>
    <text x="92" y="126" text-anchor="middle" font-size="10.5" class="svg-ink svg-bold">Onboarded!</text>
    <rect x="374" y="108" width="124" height="28" rx="3" class="svg-cached"/>
    <text x="436" y="126" text-anchor="middle" font-size="10.5" class="svg-muted">copy retained</text>
    <path d="M 436 108 Q 264 6 92 103" class="svg-line-ink" marker-end="url(#m-ch4-ink)"/>
    <text x="264" y="24" text-anchor="middle" font-size="10.5" class="svg-ink svg-bold">fetch KV blocks (cheaper than prefill)</text>
  </g>
</svg>
<div class="stepfig-captions">
  <p data-cap="1"><span class="lf-step-name">Hot in GPU HBM</span> While turns arrive seconds apart, the prefix stays resident in GPU high-bandwidth memory.</p>
  <p data-cap="2"><span class="lf-step-name">Demote to Host DRAM</span> When other traffic needs GPU memory, tiered caches copy idle blocks across PCIe or NVLink into host RAM.</p>
  <p data-cap="3"><span class="lf-step-name">Spill to NVMe or shared KV store</span> Over minutes or hours, colder blocks drop to local SSDs or cluster storage—which is how extended 1-hour and 12-hour TTLs fit.</p>
  <p data-cap="4"><span class="lf-step-name">Onboard on hit</span> When your session wakes up, reading precomputed KV blocks back into GPU memory beats recomputing 92,000 tokens from scratch.</p>
</div>
{{< /stepfig >}}

### Where kept prefixes live

GPU {{< term "HBM" "An H200 holds 141 GB of HBM3e at 4.8 TB/s, roughly 70x faster than PCIe Gen5 transfers from host DRAM." >}} is tiny compared to total fleet traffic. Even after GQA and sliding windows, an 80 GB GPU can only hold a handful of 100k-token sessions alongside model weights.

Open engines solve this by treating HBM as Tier 1 of a storage hierarchy: **SGLang HiCache** ([`docs/docs/advanced_features/hicache_design.mdx`](https://github.com/sgl-project/sglang/blob/66c52a1900e0455bc3c83227a35618eed65dcf05/docs/docs/advanced_features/hicache_design.mdx)), **LMCache** ([`LMCache/LMCache`](https://github.com/LMCache/LMCache/tree/eb8e5d6f986a07d5cca05325cdf2f965db5b7d91)), and **NVIDIA Dynamo KVBM** ([`ai-dynamo/dynamo`](https://github.com/ai-dynamo/dynamo/tree/3bc5aa3d7af858d9c96a6ae5637f24eb334a67d3)) all offload evicted KV blocks asynchronously to host DRAM, local NVMe disks, or shared cluster stores and stream them back when a matching prefix returns.

### What gets pushed out

Tiered caches juggle two eviction clocks. Under heavy traffic, **LRU pressure** demotes the least-recently-used prefix out of HBM first, then out of DRAM, and eventually drops it altogether before any advertised TTL finishes.

Under light traffic, an explicit **TTL** sweeps idle entries on schedule so tenants do not squat on memory indefinitely. Either mechanism turns a warm prompt cold without any change to your request bytes.

### Why routing decides a hit

Even if your prefix is still hot in HBM on Server A, a normal round-robin load balancer has no idea where it lives. Send Turn 40 to Server A and Turn 41 to Server B, and Server B has to recompute all 92,000 tokens from scratch.

{{< stepfig id="fig-routing" n="4.2" label="Same prompt, two routers: round-robin vs. prefix-aware routing" steps="3" >}}
<svg viewBox="0 0 700 205" class="pc-svg" role="img" aria-label="Three-step routing diagram showing warm prefix on Server A, round-robin miss on Server B, and session-aware router hit on Server A">
  <defs>
    <marker id="m-ch4-r-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-ink"/>
    </marker>
    <marker id="m-ch4-r-miss" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" class="svg-arrow-miss"/>
    </marker>
  </defs>

  <!-- Request box -->
  <rect x="20" y="72" width="132" height="60" rx="4" class="svg-active"/>
  <text x="86" y="96" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">Turn 40</text>
  <text x="86" y="114" text-anchor="middle" font-size="10.5" class="svg-muted">92,047 tokens</text>

  <!-- Router box -->
  <rect x="218" y="72" width="144" height="60" rx="4" class="svg-surface"/>
  <text x="290" y="96" text-anchor="middle" font-size="11.5" class="svg-ink svg-bold">LOAD BALANCER</text>

  <!-- Server A (warm) -->
  <rect x="444" y="20" width="236" height="66" rx="4" class="svg-surface"/>
  <text x="460" y="42" font-size="11.5" class="svg-ink svg-bold">Server A</text>
  <g data-s="1,2">
    <rect x="460" y="50" width="204" height="26" rx="2" class="svg-cached"/>
    <text x="562" y="67" text-anchor="middle" font-size="10.5" class="svg-ink">Warm prefix: 91,904 tok</text>
  </g>

  <!-- Server B (cold) -->
  <rect x="444" y="118" width="236" height="66" rx="4" class="svg-surface"/>
  <text x="460" y="140" font-size="11.5" class="svg-ink svg-bold">Server B</text>
  <g data-s="1,3">
    <rect x="460" y="148" width="204" height="26" rx="2" class="svg-line-dashed"/>
    <text x="562" y="165" text-anchor="middle" font-size="10.5" class="svg-muted">Cold (other sessions)</text>
  </g>

  <!-- Step 1: Initial state -->
  <g data-s="1">
    <text x="290" y="116" text-anchor="middle" font-size="10.5" class="svg-muted">decides worker</text>
    <line x1="152" y1="102" x2="212" y2="102" class="svg-line-ink" marker-end="url(#m-ch4-r-ink)"/>
  </g>

  <!-- Step 2: Blind round-robin -> Server B miss -->
  <g data-s="2">
    <text x="290" y="116" text-anchor="middle" font-size="10.5" class="svg-miss-txt svg-bold">round-robin</text>
    <line x1="152" y1="102" x2="212" y2="102" class="svg-accent-stroke" marker-end="url(#m-ch4-r-miss)"/>
    <path d="M 362 108 L 438 148" class="svg-accent-stroke" marker-end="url(#m-ch4-r-miss)"/>
    <rect x="460" y="148" width="204" height="26" rx="2" class="svg-miss-box"/>
    <text x="562" y="165" text-anchor="middle" font-size="10.5" class="svg-miss-txt svg-bold">MISS: recompute 92,047</text>
  </g>

  <!-- Step 3: Prefix / session-aware router -> Server A hit -->
  <g data-s="3">
    <text x="290" y="116" text-anchor="middle" font-size="10.5" class="svg-ink svg-bold">cache-aware key</text>
    <line x1="152" y1="102" x2="212" y2="102" class="svg-line-ink" marker-end="url(#m-ch4-r-ink)"/>
    <path d="M 362 96 L 438 56" class="svg-line-ink" marker-end="url(#m-ch4-r-ink)"/>
    <rect x="460" y="50" width="204" height="26" rx="2" class="svg-active"/>
    <text x="562" y="67" text-anchor="middle" font-size="10.5" class="svg-ink svg-bold">HIT: 91,904 cached (+143)</text>
  </g>
</svg>
<div class="stepfig-captions">
  <p data-cap="1"><span class="lf-step-name">State of the fleet</span> Turn 39 ran on Server A, leaving 91,904 cached tokens warm there while Server B holds unrelated sessions.</p>
  <p data-cap="2"><span class="lf-step-name">Blind round-robin misses</span> Without a routing hint, the load balancer sends Turn 40 to Server B. The prompt is byte-identical, yet every token runs cold.</p>
  <p data-cap="3"><span class="lf-step-name">Cache-aware routing hits</span> Using a prefix hash or session routing key steers Turn 40 back to Server A, reusing 99.8% of the prompt.</p>
</div>
{{< /stepfig >}}

That is why modern inference gateways inspect prefixes or session keys before picking a replica: **SGLang Router** tracks radix trees across workers, **llm-d** scores replicas by estimated KV overlap ([`docs/architecture/kv-management/prefix-cache-aware-routing.md`](https://github.com/llm-d/llm-d/blob/5f24633e0d68cfd02b1876cb650fc5272b714212/docs/architecture/kv-management/prefix-cache-aware-routing.md)), and OpenAI documents routing requests by the first ~256 tokens combined with an optional `prompt_cache_key`.

### How misses are counted

When a fleet's hit rate drops, operators need to know *where* tokens fell out. NVIDIA Dynamo exposes this as a four-stage **KV Cache Reuse Funnel** (`F0 → F2 → F3 → F4`) under `--router-mode kv`:

{{< fig n="4.3" caption="Each narrowing step isolates a different culprit: cold prompts or edits drop between F0 and F2; load-balancer diversions drop between F2 and F3; local eviction drops between F3 and F4." >}}
<svg viewBox="0 0 700 210" class="pc-svg" role="img" aria-label="Four-stage horizontal funnel diagram showing incoming tokens narrowing through cluster cache presence, selected worker match, and actual backend worker reuse">
  <!-- F0: 100% (440px) -->
  <text x="16" y="42" font-size="11.5" class="svg-ink svg-bold">F0 Incoming</text>
  <rect x="132" y="22" width="430" height="30" rx="3" class="svg-active"/>
  <text x="347" y="41" text-anchor="middle" font-size="11" class="svg-ink">All prompt tokens arriving at router</text>

  <!-- F2: Cluster match (350px) + drop label -->
  <text x="16" y="88" font-size="11.5" class="svg-ink svg-bold">F2 Best node</text>
  <rect x="132" y="68" width="340" height="30" rx="3" class="svg-cached"/>
  <text x="302" y="87" text-anchor="middle" font-size="11" class="svg-ink">Cached on best eligible worker</text>
  <rect x="476" y="68" width="86" height="30" rx="2" class="svg-miss-box"/>
  <text x="572" y="87" font-size="10.5" class="svg-miss-txt">Cold / edit / TTL</text>

  <!-- F3: Selected node (290px) + drop label -->
  <text x="16" y="134" font-size="11.5" class="svg-ink svg-bold">F3 Selected</text>
  <rect x="132" y="114" width="286" height="30" rx="3" class="svg-cached"/>
  <text x="275" y="133" text-anchor="middle" font-size="11" class="svg-ink">Estimated on chosen worker</text>
  <rect x="422" y="114" width="50" height="30" rx="2" class="svg-miss-box"/>
  <text x="482" y="133" font-size="10.5" class="svg-miss-txt">Routing / queue overflow</text>

  <!-- F4: Worker reuse (260px) + drop label -->
  <text x="16" y="180" font-size="11.5" class="svg-ink svg-bold">F4 Reused</text>
  <rect x="132" y="160" width="256" height="30" rx="3" class="svg-cached"/>
  <text x="260" y="179" text-anchor="middle" font-size="11" class="svg-ink svg-bold">Actual KV tokens reused</text>
  <rect x="392" y="160" width="26" height="30" rx="2" class="svg-miss-box"/>
  <text x="428" y="179" font-size="10.5" class="svg-miss-txt">Evicted before prefill</text>
</svg>
{{< /fig >}}

Watching the three drop-offs separately stops teams from blaming the wrong layer. A big `F0 → F2` drop is a client-side prompt stability or TTL issue; a big `F2 → F3` drop (`overlap_blocks_lost`) means overloaded workers forced the router away from the warm node.

{{< question q=`Your multi-tenant app sends 60 parallel requests per second that all share the same 8,000-token system prompt, and you pass the exact same <code>prompt_cache_key</code> on all 60. Suddenly your hit rate drops. Why?` >}}One sticky key funnels all 60 requests onto a single worker replica. Once that worker's queue backs up, the router spills overflow traffic to cold replicas (an <code>F2 → F3</code> routing miss). Per-session keys spread load across the fleet while keeping each conversation sticky.{{< /question >}}

Everything up to here happens inside the provider's data center. The next chapter covers the surface area you actually see and pay for: the public API controls, TTLs, and pricing multipliers.
