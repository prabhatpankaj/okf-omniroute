"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

type OKFNode = {
  id: string;
  type: string;
  subtype?: string;
  title: string;
  file: string;
  data: Record<string, unknown>;
};
type OKFEdge = { from: string; to: string; relation: string };
type Graph = { nodes: OKFNode[]; edges: OKFEdge[] };

const COLUMN_ORDER = [
  "incident",
  "zone",
  "unit",
  "hospital",
  "infrastructure",
];

const TYPE_STYLE: Record<
  string,
  { bg: string; border: string; label: string }
> = {
  incident: { bg: "#fee2e2", border: "#dc2626", label: "Incidents" },
  zone: { bg: "#f3e8ff", border: "#7c3aed", label: "Zones" },
  unit: { bg: "#dbeafe", border: "#2563eb", label: "Units" },
  hospital: { bg: "#dcfce7", border: "#16a34a", label: "Hospitals" },
  infrastructure: {
    bg: "#f5f5f4",
    border: "#57534e",
    label: "Infrastructure",
  },
};

const RELATION_STYLE: Record<string, string> = {
  depends_on: "#ef4444",
  serves: "#10b981",
  impacts: "#f97316",
  risks: "#f59e0b",
  owner: "#8b5cf6",
};

const SUGGESTIONS = [
  "Which hospitals will be affected if the Mithi River floods?",
  "What depends on Tata Power?",
  "Who owns Sion Hospital and what does it serve?",
  "Show all assets impacted by today's monsoon incident.",
];

const COLUMN_WIDTH = 280;
const ROW_HEIGHT = 100;

function toReactFlow(graph: Graph): { nodes: Node[]; edges: Edge[] } {
  const grouped: Record<string, OKFNode[]> = {};
  for (const n of graph.nodes) (grouped[n.type] ||= []).push(n);

  const nodes: Node[] = [];
  COLUMN_ORDER.forEach((type, col) => {
    const items = grouped[type] ?? [];
    items.forEach((item, row) => {
      const style = TYPE_STYLE[type];
      nodes.push({
        id: item.id,
        position: { x: col * COLUMN_WIDTH, y: row * ROW_HEIGHT },
        data: {
          label: (
            <div className="text-left">
              <div className="text-[10px] uppercase tracking-wider text-neutral-500">
                {item.subtype ?? type}
              </div>
              <div className="text-sm font-semibold leading-tight">
                {item.title}
              </div>
              <div className="text-[10px] text-neutral-500 mt-0.5">
                {item.id}
              </div>
            </div>
          ),
        },
        style: {
          background: style?.bg ?? "#f5f5f5",
          border: `2px solid ${style?.border ?? "#404040"}`,
          borderRadius: 8,
          padding: 8,
          width: 220,
          fontSize: 12,
        },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      });
    });
  });

  const edges: Edge[] = graph.edges.map((e, i) => ({
    id: `e-${i}`,
    source: e.from,
    target: e.to,
    label: e.relation,
    labelStyle: { fontSize: 10, fontWeight: 500 },
    style: {
      stroke: RELATION_STYLE[e.relation] ?? "#9ca3af",
      strokeWidth: 1.5,
    },
    animated: e.relation === "impacts",
  }));

  return { nodes, edges };
}

export default function DemoPage() {
  const [graph, setGraph] = useState<Graph | null>(null);
  const [input, setInput] = useState("");
  const { messages, sendMessage, status } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });

  useEffect(() => {
    fetch("/api/graph")
      .then((r) => r.json())
      .then(setGraph);
  }, []);

  const flow = useMemo(
    () => (graph ? toReactFlow(graph) : { nodes: [], edges: [] }),
    [graph],
  );

  return (
    <div className="mx-auto max-w-[1600px] px-6 py-6 grid gap-4 lg:grid-cols-[1.4fr_1fr] h-screen">
      <section className="flex flex-col min-h-0">
        <div className="mb-3">
          <h1 className="text-xl font-semibold">
            Project Sentinel — Mumbai Monsoon
          </h1>
          <p className="text-xs text-neutral-500">
            {graph
              ? `${graph.nodes.length} OKF nodes · ${graph.edges.length} relationships`
              : "Loading…"}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 mb-2 text-[11px]">
          {Object.entries(TYPE_STYLE).map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-2.5 h-2.5 rounded-sm"
                style={{ background: v.bg, border: `1.5px solid ${v.border}` }}
              />
              {v.label}
            </span>
          ))}
          <span className="text-neutral-400">·</span>
          {Object.entries(RELATION_STYLE).map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-4 h-0.5"
                style={{ background: v }}
              />
              {k}
            </span>
          ))}
        </div>

        <div className="flex-1 min-h-0 border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden bg-white">
          {graph && (
            <ReactFlow
              nodes={flow.nodes}
              edges={flow.edges}
              fitView
              proOptions={{ hideAttribution: true }}
              nodesDraggable
              nodesConnectable={false}
              elementsSelectable
            >
              <Background gap={20} size={1} color="#e5e7eb" />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(n) => {
                  const bg = (n.style as { background?: string })?.background;
                  return bg ?? "#e5e7eb";
                }}
              />
            </ReactFlow>
          )}
        </div>
      </section>

      <section className="flex flex-col min-h-0 border rounded-lg border-neutral-200 dark:border-neutral-800">
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 text-sm font-medium">
          Sentinel Operator Console
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
          {messages.length === 0 && (
            <div className="space-y-2">
              <p className="text-sm text-neutral-500">Try one:</p>
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => sendMessage({ text: s })}
                  className="block text-left text-sm px-3 py-2 rounded border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900 w-full"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className="text-sm">
              <div className="text-xs font-semibold uppercase text-neutral-500 mb-1">
                {m.role}
              </div>
              <div className="whitespace-pre-wrap leading-relaxed">
                {m.parts.map((p, i) =>
                  p.type === "text" ? <span key={i}>{p.text}</span> : null,
                )}
              </div>
            </div>
          ))}
          {status === "streaming" && (
            <div className="text-xs text-neutral-500">thinking…</div>
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!input.trim()) return;
            sendMessage({ text: input });
            setInput("");
          }}
          className="p-3 border-t border-neutral-200 dark:border-neutral-800 flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about Mumbai monsoon response…"
            className="flex-1 px-3 py-2 rounded border border-neutral-200 dark:border-neutral-800 bg-transparent text-sm"
          />
          <button
            type="submit"
            disabled={status === "streaming"}
            className="px-4 py-2 rounded bg-black text-white text-sm dark:bg-white dark:text-black disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </section>
    </div>
  );
}
