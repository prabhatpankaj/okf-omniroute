import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

export type OKFNode = {
  id: string;
  type: string;
  subtype?: string;
  title: string;
  file: string;
  data: Record<string, unknown>;
  body: string;
};

export type OKFEdge = {
  from: string;
  to: string;
  relation: string;
};

export type OKFGraph = {
  nodes: OKFNode[];
  edges: OKFEdge[];
};

const RELATION_FIELDS = [
  "depends_on",
  "serves",
  "impacts",
  "risks",
  "owner",
];

const KNOWLEDGE_DIR = path.join(process.cwd(), "knowledge");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile() && entry.name.endsWith(".md")) out.push(full);
  }
  return out;
}

let cached: OKFGraph | null = null;

export function loadGraph(force = false): OKFGraph {
  if (cached && !force) return cached;

  const nodes: OKFNode[] = [];
  const edges: OKFEdge[] = [];

  const files = fs.existsSync(KNOWLEDGE_DIR) ? walk(KNOWLEDGE_DIR) : [];
  for (const file of files) {
    const raw = fs.readFileSync(file, "utf8");
    const { data, content } = matter(raw);
    const id = (data.id as string) ?? path.basename(file, ".md");
    nodes.push({
      id,
      type: (data.type as string) ?? "unknown",
      subtype: data.subtype as string | undefined,
      title: (data.title as string) ?? id,
      file: path.relative(process.cwd(), file),
      data,
      body: content.trim(),
    });
  }

  const known = new Set(nodes.map((n) => n.id));
  for (const node of nodes) {
    for (const field of RELATION_FIELDS) {
      const value = node.data[field];
      if (!value) continue;
      const targets = Array.isArray(value) ? value : [value];
      for (const target of targets) {
        const to = String(target);
        if (!known.has(to)) continue;
        edges.push({ from: node.id, to, relation: field });
      }
    }
  }

  cached = { nodes, edges };
  return cached;
}

export function neighbors(
  graph: OKFGraph,
  id: string,
  depth = 1,
): OKFNode[] {
  const byId = new Map(graph.nodes.map((n) => [n.id, n] as const));
  const visited = new Set<string>([id]);
  let frontier = [id];
  for (let d = 0; d < depth; d++) {
    const next: string[] = [];
    for (const nodeId of frontier) {
      for (const edge of graph.edges) {
        const other =
          edge.from === nodeId ? edge.to : edge.to === nodeId ? edge.from : null;
        if (other && !visited.has(other)) {
          visited.add(other);
          next.push(other);
        }
      }
    }
    frontier = next;
  }
  return [...visited]
    .map((n) => byId.get(n))
    .filter((n): n is OKFNode => Boolean(n));
}

export function search(graph: OKFGraph, query: string): OKFNode[] {
  const q = query.toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  const scored = graph.nodes.map((n) => {
    const hay =
      `${n.id} ${n.title} ${n.type} ${n.subtype ?? ""} ${JSON.stringify(n.data)} ${n.body}`.toLowerCase();
    let score = 0;
    for (const t of tokens) if (hay.includes(t)) score += 1;
    return { node: n, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((s) => s.node);
}

export function subgraphContext(nodes: OKFNode[], graph: OKFGraph): string {
  const ids = new Set(nodes.map((n) => n.id));
  const relevantEdges = graph.edges.filter(
    (e) => ids.has(e.from) || ids.has(e.to),
  );
  const nodeBlock = nodes
    .map(
      (n) =>
        `## ${n.title} (id: ${n.id}, type: ${n.type})\n${JSON.stringify(n.data, null, 2)}\n\n${n.body}`,
    )
    .join("\n\n---\n\n");
  const edgeBlock = relevantEdges
    .map((e) => `- ${e.from} --[${e.relation}]--> ${e.to}`)
    .join("\n");
  return `# Retrieved OKF Nodes\n\n${nodeBlock}\n\n# Relationships\n\n${edgeBlock}`;
}
