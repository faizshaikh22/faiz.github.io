+++
title = 'Keep the tool list fixed · LLM Prompt Caching'
navTitle = 'Keep the tool list fixed'
chapterNo = 'R2'
eyebrow = 'Part 2 · Rule 2'
part = 2
weight = 7
date = '2026-12-04T22:00:00+05:30'
url = '/posts/llm-prompt-caching/rule-2-fixed-tools/'
description = 'Why adding one tool schema mid-session can cost the entire prefix.'
+++

{{< fig n="R2.1" caption="Providers serialize the tools array right at the start of the prompt. Inserting or removing one MCP tool at position 0 invalidates both the system prompt and all 92,000 tokens of history behind it." >}}
<svg viewBox="0 0 700 152" class="pc-svg" role="img" aria-label="Two-row shared-scale bar comparing editing top-level tools causing a full cache miss against keeping tools frozen and appending deferred or inline tool updates">
  <!-- Row 1: Top-level tool edit -->
  <text x="112" y="54" text-anchor="end" font-size="11.5" class="svg-miss-txt svg-bold">Edit tools[]</text>
  <rect x="122" y="34" width="96" height="30" rx="2" class="svg-miss-solid"/><text x="170" y="53" text-anchor="middle" font-size="10.5" class="svg-miss-txt svg-bold">Tools (+1)</text>
  <rect x="220" y="34" width="440" height="30" rx="2" class="svg-miss-box"/><text x="440" y="53" text-anchor="middle" font-size="11" class="svg-miss-txt svg-bold">System + entire history miss behind it</text>
  <line x1="170" y1="34" x2="170" y2="20" class="svg-accent-stroke"/>
  <text x="170" y="15" text-anchor="middle" font-size="10.5" class="svg-miss-txt">Tools serialize first on Anthropic &amp; OpenAI</text>

  <!-- Row 2: Frozen tools + deferred / inline update -->
  <text x="112" y="128" text-anchor="end" font-size="11.5" class="svg-ink svg-bold">Frozen tools</text>
  <rect x="122" y="108" width="96" height="30" rx="2" class="svg-cached"/><text x="170" y="127" text-anchor="middle" font-size="10.5" class="svg-ink">Tools (fixed)</text>
  <rect x="220" y="108" width="388" height="30" rx="2" class="svg-cached"/><text x="414" y="127" text-anchor="middle" font-size="10.5" class="svg-ink">System + history (reused verbatim)</text>
  <rect x="610" y="108" width="50" height="30" rx="2" class="svg-active"/><text x="635" y="127" text-anchor="middle" font-size="10" class="svg-ink svg-bold">+tool</text>

</svg>
{{< /fig >}}

### The rule

Do not add, remove, rename, or reorder JSON tool schemas at the top of the request mid-session. On Anthropic, OpenAI, and DeepSeek, tool schemas render into tokens *before* the conversation messages (and on Anthropic, even before `system`), so toggling one tool definition blows away the entire prefix.

### How the four harnesses handle it

**OpenCode** treats tool state as one leading declaration plus ordered `Message.tools` markers ([`packages/ai/src/tool-updates.ts#L1-L4, #L29-L32`](https://github.com/anomalyco/opencode/blob/6868da22c44a9aa29a697473ec65f40f8fbc77a1/packages/ai/src/tool-updates.ts#L1-L32)):

```ts
// A protocol that can send some changes in place keeps them where they are,
// so the leading declaration, and the prompt cache behind it, stays fixed.
export const toolUpdateKinds = (request: LLMRequest) => {
  const encoding = Api.record(request.model.api).protocol.toolUpdates
  return (request.model.capabilities?.tools?.updates ?? []).filter((kind) => encoding?.kinds.includes(kind))
}
```

Line 31 checks whether the route supports in-place tool updates; when it does, OpenCode appends the tool delta in message order rather than mutating the leading `tools` array.

**Codex** preserves `last_inference_tools` across turns ([`codex-rs/core/src/client.rs#L233-L234`](https://github.com/openai/codex/blob/906c97adca78d67e0e9852c7178a305131b94c8f/codex-rs/core/src/client.rs#L233-L234)), but runtime MCP refreshes can still invalidate and rebuild tool catalogs mid-session ([`codex-rs/core/src/session/config_refresh.rs#L29-L33`](https://github.com/openai/codex/blob/906c97adca78d67e0e9852c7178a305131b94c8f/codex-rs/core/src/session/config_refresh.rs#L29-L33)):

```rust
self.services.mcp_runtime.invalidate_resource_caches();
self.mark_mcp_runtime_dirty(McpRefreshReason::EnterpriseAuthDisabled);
```

When MCP servers connect or drop during a live session, the top-level tool list changes, which resets the prefix from that point on.

**pi** discovered an even subtler provider quirk on Anthropic: enabling native mid-conversation tool changes injects hidden provider scaffolding, causing a full miss on the *first* tool change if you wait to turn it on. So pi declares a tiny permanent deferred placeholder from Turn 1 ([`packages/ai/src/api/anthropic-messages.ts#L223-L228`](https://github.com/earendil-works/pi/blob/35690c6ded0c2f8bd5d53055694c794efd028dc0/packages/ai/src/api/anthropic-messages.ts#L223-L228)):

```ts
const DEFERRED_TOOL_PLACEHOLDER: BetaTool = {
	name: "__pi_deferred_placeholder__",
	description: "Reserved placeholder. Never available. Never call this.",
	input_schema: { type: "object", properties: {}, required: [] },
	defer_loading: true,
};
```

Line 227 (`defer_loading: true`) locks Anthropic's hidden deferred-tool scaffolding into the Turn 1 cached prefix so later tool additions never trigger a cold rebuild.

**DSH** tackles tool churn in two ways. In Programmatic Tool Calling (PTC) mode, the model sees exactly **one** fixed tool schema—`run_code`—and calls all other tools inside TypeScript ([`packages/core/tool-registry-ptc/src/index.ts#L16`](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/core/tool-registry-ptc/src/index.ts#L16)). In native mode, DSH lowers tool edits as in-history `tool_addition` / `tool_removal` developer blocks ([`packages/llm/llm-deepseek/src/serialize.ts#L46-L48, #L165`](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/llm/llm-deepseek/src/serialize.ts#L160-L167)) and emits its own `ANTHROPIC_TOOL_UPDATE_PLACEHOLDER` on Anthropic (`packages/llm/llm-pi-ai/src/adapter.ts#L74-L78`):

```ts
const PTC_ONLY_INSTRUCTION = `\`${RUN_CODE_NAME}\` is the only tool you can call directly — a tool call naming any other tool fails. Reach every tool the SDK declares below from inside the program.`
```

Collapsing dozens of volatile tool schemas into one permanent `run_code` schema makes tool-list invalidation impossible in PTC sessions.

{{< verdicts >}}
OpenCode | follows | Models tool changes as ordered `Message.tools` markers; keeps leading `tools` fixed on supporting protocols.
Codex | partly | Retains `last_inference_tools` across turns, but runtime MCP refreshes can still mutate top-level tool schemas.
pi | follows | Declares `DEFERRED_TOOL_PLACEHOLDER` (`defer_loading: true`) from Turn 1 plus `INLINE_TOOLS_BETA` to preserve scaffolding.
DSH | follows | Single immutable `run_code` schema in PTC mode; native mode uses in-history `tool_addition`/`tool_removal` plus deferred placeholders.
{{< /verdicts >}}
