import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  type UIMessage,
} from "ai";
import { loadGraph, search, neighbors, subgraphContext } from "@/lib/okf";

export const runtime = "nodejs";
export const maxDuration = 60;

const BASE = process.env.OMNIROUTE_BASE_URL ?? "http://localhost:20128/v1";
const KEY = process.env.OMNIROUTE_API_KEY ?? "";
const MODEL = process.env.OMNIROUTE_MODEL ?? "auto";

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

type OmniMeta = {
  requestedModel: string;
  resolvedModel?: string;
  provider?: string;
  latencyMs?: string;
  cost?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  contextNodes: number;
  contextEdges: number;
};

type OmniResult = { text: string; meta: OmniMeta };

async function callOmniroute(
  messages: ChatMessage[],
  contextNodes: number,
  contextEdges: number,
): Promise<OmniResult> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${KEY}`,
    },
    body: JSON.stringify({ model: MODEL, stream: false, messages }),
  });
  if (!res.ok) {
    throw new Error(`omniroute HTTP ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content) {
    throw new Error(
      `omniroute returned no content: ${JSON.stringify(data).slice(0, 200)}`,
    );
  }
  const meta: OmniMeta = {
    requestedModel: MODEL,
    resolvedModel:
      res.headers.get("x-omniroute-model") ?? data?.model ?? undefined,
    provider: res.headers.get("x-omniroute-provider") ?? undefined,
    latencyMs: res.headers.get("x-omniroute-latency-ms") ?? undefined,
    cost: res.headers.get("x-omniroute-response-cost") ?? undefined,
    promptTokens: data?.usage?.prompt_tokens,
    completionTokens: data?.usage?.completion_tokens,
    totalTokens: data?.usage?.total_tokens,
    contextNodes,
    contextEdges,
  };
  return { text: content, meta };
}

function flattenUIMessage(m: UIMessage): ChatMessage {
  const text = m.parts
    .filter((p) => p.type === "text")
    .map((p) => (p as { text: string }).text)
    .join("\n");
  return { role: m.role as ChatMessage["role"], content: text };
}

function formatMeta(meta: OmniMeta): string {
  const parts = [
    `via omniroute → ${meta.resolvedModel ?? "?"}${meta.provider ? ` (${meta.provider})` : ""}`,
    `requested: ${meta.requestedModel}`,
    `tokens: ${meta.promptTokens ?? "?"} in · ${meta.completionTokens ?? "?"} out · ${meta.totalTokens ?? "?"} total`,
    `context: ${meta.contextNodes} nodes, ${meta.contextEdges} edges`,
  ];
  if (meta.latencyMs) parts.push(`latency: ${meta.latencyMs}ms`);
  if (meta.cost && meta.cost !== "0.0000000000") parts.push(`cost: $${meta.cost}`);
  return `\n\n---\n_${parts.join(" · ")}_`;
}

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const userText = flattenUIMessage(messages[messages.length - 1]).content;

  const graph = loadGraph();
  const hits = search(graph, userText);
  const expanded = new Map<string, ReturnType<typeof loadGraph>["nodes"][number]>();
  for (const hit of hits) {
    for (const n of neighbors(graph, hit.id, 1)) expanded.set(n.id, n);
  }
  const contextNodes = [...expanded.values()];
  const contextEdgeCount = graph.edges.filter((e) => {
    const ids = new Set(contextNodes.map((n) => n.id));
    return ids.has(e.from) || ids.has(e.to);
  }).length;
  const context = contextNodes.length
    ? subgraphContext(contextNodes, graph)
    : "No matching nodes found in the knowledge graph.";

  const system = `You are Sentinel, an AI operator for a smart-city emergency response platform.
You answer using ONLY the Open Knowledge Format (OKF) context provided below.
If the context does not contain the answer, say so — do not invent assets, hospitals, or units.
Cite node ids in square brackets, e.g. [hospital-central], and prefer bullet lists.

${context}`;

  const modelMessages: ChatMessage[] = [
    { role: "system", content: system },
    ...messages.map(flattenUIMessage),
  ];

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const id = crypto.randomUUID();
      writer.write({ type: "text-start", id });
      try {
        const { text, meta } = await callOmniroute(
          modelMessages,
          contextNodes.length,
          contextEdgeCount,
        );
        console.log("[omniroute]", JSON.stringify(meta));
        writer.write({ type: "text-delta", id, delta: text + formatMeta(meta) });
      } catch (err) {
        writer.write({
          type: "text-delta",
          id,
          delta: `⚠️ ${(err as Error).message}`,
        });
      } finally {
        writer.write({ type: "text-end", id });
      }
    },
  });

  return createUIMessageStreamResponse({ stream });
}
