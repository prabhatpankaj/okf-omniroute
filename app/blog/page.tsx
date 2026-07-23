import Link from "next/link";

export const metadata = {
  title:
    "Stop Treating AI Like a Better Search Engine — Building an AI-Native Smart City with OKF",
  description:
    "Why the next AI architecture is not a bigger context window, but a continuously updated knowledge graph anyone can read.",
};

export default function BlogPage() {
  return (
    <article className="mx-auto max-w-3xl px-6 py-16 blog">
      <p className="text-xs uppercase tracking-widest text-neutral-500">
        Architecture · 12 min read
      </p>
      <h1 className="!mb-2">
        Stop Treating AI Like a Better Search Engine
      </h1>
      <p className="text-lg text-neutral-500 !mt-0">
        Building an AI-native Mumbai monsoon response system with the Open
        Knowledge Format.
      </p>

      <p>
        Most organizations approach AI the same way they approached search
        twenty years ago: dump documents into a vector database, run semantic
        search, hand the results to a language model, and hope it understands
        the context. It works — until the system grows.
      </p>

      <p>
        Imagine the operations centre of a metro like Mumbai: hundreds of
        hospitals, thousands of police beats, two power distribution companies,
        a municipal water grid, an ambulance service, a fire brigade, an NDRF
        battalion, and — every monsoon — a river that decides whether the day
        is calm or catastrophic. Now ask an AI assistant:
      </p>

      <blockquote>
        <em>
          &ldquo;If the Mithi River crosses the danger mark tonight, which
          hospitals are most at risk, and what is the fastest evacuation
          route?&rdquo;
        </em>
      </blockquote>

      <p>
        This isn&apos;t a search problem. It&apos;s a knowledge problem — and
        no amount of embeddings or context window will fix it.
      </p>

      <h2>Project Sentinel</h2>
      <p>
        To make the idea concrete, this post uses a fictional
        <strong> AI-native emergency response platform</strong> called Project
        Sentinel, wired up around a real city&apos;s risk profile: Mumbai
        during the south-west monsoon. It ingests BMC sensors, hospital rosters,
        Tata Power and Adani Electricity feeds, 108 ambulance positions, Mumbai
        Police beats, and NDRF liaison notes — all continuously producing
        knowledge.
      </p>

      <h3>The Traditional AI Stack</h3>
      <pre><code>{`Data Sources
    │
    ▼
Vector DB
    │
    ▼
  LLM`}</code></pre>

      <p>Problems:</p>
      <ul>
        <li>No ownership information.</li>
        <li>No relationships between assets.</li>
        <li>No historical context.</li>
        <li>No incident lineage.</li>
        <li>
          Expensive token consumption (often 50k–200k tokens per question).
        </li>
      </ul>

      <h2>Enter the Open Knowledge Format</h2>
      <p>
        Google&apos;s <strong>Open Knowledge Format (OKF)</strong> proposes
        something almost boringly simple:
      </p>

      <blockquote>
        Knowledge should be portable, versioned, and understandable by both
        humans and AI.
      </blockquote>

      <p>
        Instead of trapping information inside proprietary databases, every
        piece of knowledge becomes a version-controlled Markdown file with a
        YAML front-matter header. Every file is a node. Every link is an edge.
      </p>

      <pre><code>{`---
id: hospital-sion
type: hospital
title: LTMG Sion Hospital
location: Sion, Mumbai
capacity: 1400
owner: BMC (Brihanmumbai Municipal Corporation)
depends_on:
  - power-tata
  - water-bmc
serves:
  - zone-kurla
  - zone-dharavi
  - zone-sion
tags: [public, teaching, flood-vulnerable]
---

# LTMG Sion Hospital

Lokmanya Tilak Municipal General Hospital. Sits 800m from the Mithi River
and floods almost every monsoon — ground floor was submerged in July 2005.
Serves the densely populated Kurla / Dharavi belt.`}</code></pre>

      <p>
        That&apos;s it. No SDK, no runtime, no vendor. A folder of files sits
        beside your code:
      </p>

      <pre><code>{`sentinel/
├── app/
├── knowledge/
│   ├── hospitals/       KEM · Sion · Nair · Lilavati
│   ├── infrastructure/  Tata Power · Adani · BMC Water
│   ├── units/           108 Ambulance · Kurla Police · BMC Rescue · Shelter
│   ├── zones/           Kurla · Dharavi · Bandra · Sion · Parel · Mithi Basin
│   └── incidents/       Mithi flood alert — 23 July 2026
└── lib/okf.ts`}</code></pre>

      <h2>From Files to Graph</h2>
      <p>
        Parsing OKF into a queryable graph is a hundred lines of code. In this
        repo, <code>lib/okf.ts</code> walks the <code>knowledge/</code>{" "}
        directory, parses front-matter with <code>gray-matter</code>, and
        materialises nodes and edges from a fixed set of relationship fields
        (<code>depends_on</code>, <code>serves</code>, <code>impacts</code>,
        <code> risks</code>, <code>owner</code>). No Neo4j required to see the
        idea work — you can graduate later.
      </p>

      <pre><code>{`export function loadGraph(): OKFGraph {
  const nodes: OKFNode[] = [];
  const edges: OKFEdge[] = [];
  for (const file of walk("knowledge")) {
    const { data, content } = matter(fs.readFileSync(file, "utf8"));
    nodes.push({ id: data.id, type: data.type, title: data.title, data, body: content });
  }
  for (const node of nodes)
    for (const field of ["depends_on", "serves", "impacts", "risks", "owner"])
      for (const target of [].concat(node.data[field] ?? []))
        edges.push({ from: node.id, to: String(target), relation: field });
  return { nodes, edges };
}`}</code></pre>

      <h2>Retrieval by Traversal, Not by Similarity</h2>
      <p>
        Vector search finds documents that <em>sound like</em> the question.
        Graph traversal finds assets that are <em>actually connected</em> to
        it. When an operator asks &ldquo;which hospitals will be affected if
        the Mithi overflows?&rdquo;, Sentinel doesn&apos;t rank chunks by
        cosine distance — it follows edges:
      </p>

      <pre><code>{`zone-mithi-basin
    ├── impacts → hospital-sion            (directly, 800m away)
    ├── impacts → water-bmc → serves → hospital-kem, hospital-nair, hospital-lilavati
    ├── impacts → zone-kurla   → served-by → unit-108-mumbai, unit-police-kurla
    └── impacts → zone-dharavi → served-by → shelter-kurla-school`}</code></pre>

      <p>
        The retrieved subgraph is small, precise, and cheap. In this demo the
        entire prompt sent to the model is under 6k tokens even though the
        knowledge base could scale to millions of files. Compare that to
        stuffing 20 files into context and hoping the model figures out how
        they relate.
      </p>

      <h2>The Chat Endpoint</h2>
      <p>
        The AI route is tiny. It searches the graph, expands one hop of
        neighbours, and injects the subgraph as the system prompt. Then it
        calls the model — but not directly.
      </p>

      <h3>Why OmniRoute sits between the app and the LLM</h3>
      <p>
        Hard-wiring a chat endpoint to Claude, OpenAI, or Gemini creates two
        problems on day one: you burn your own credit-card keys during
        development, and you can&apos;t A/B a second provider without touching
        code. Sentinel uses{" "}
        <a href="https://omniroute.online">OmniRoute</a> — a local
        OpenAI-compatible gateway that fronts 90+ providers behind a single
        <code> /v1</code> endpoint — to sidestep both.
      </p>

      <p>What OmniRoute gives you for free in this stack:</p>
      <ul>
        <li>
          <strong>One base URL, many providers.</strong> The app talks to
          <code> http://omniroute:20128/v1</code> forever. Swap Claude for
          Gemini for a self-hosted Llama by changing which provider is
          connected in the dashboard.
        </li>
        <li>
          <strong><code>model: &quot;auto&quot;</code>.</strong> OmniRoute
          picks the best-available connected provider per request. In the
          demo, one call resolved to <code>big-pickle</code> via{" "}
          <code>opencode</code>; the next hit <code>claude-sonnet-4.6</code>{" "}
          via <code>auggie</code>. The app doesn&apos;t care.
        </li>
        <li>
          <strong>Zero-cost free-tier routing.</strong> The dashboard exposes
          free provider tiers (DuckDuckGo, OpenRouter free models, and others)
          so early development runs on $0.
        </li>
        <li>
          <strong>Built-in observability.</strong> Every request is logged
          with resolved model, provider, tokens in/out, latency, and cost at{" "}
          <code>/dashboard/logs</code>. No wrapper library required.
        </li>
        <li>
          <strong>Local-first.</strong> OmniRoute runs in a container next to
          the app — no data leaves your machine unless you deliberately
          connect a hosted provider.
        </li>
      </ul>

      <pre><code>{`const graph = loadGraph();
const hits = search(graph, userText);
const context = subgraphContext(
  hits.flatMap((h) => neighbors(graph, h.id, 1)),
  graph,
);

// Same code answers with Claude, GPT-4o, Gemini, or a local model —
// OmniRoute picks based on which providers you've connected.
const res = await fetch("http://omniroute:20128/v1/chat/completions", {
  method: "POST",
  headers: { Authorization: \`Bearer \${OMNIROUTE_API_KEY}\` },
  body: JSON.stringify({
    model: "auto",
    stream: false,
    messages: [
      { role: "system", content: \`Use ONLY this OKF context:\\n\${context}\` },
      ...history,
    ],
  }),
});`}</code></pre>

      <p>
        Underneath every assistant answer in the demo, the app prints the
        actual resolved model and cost so you can see the routing decision
        in real time:
      </p>

      <pre><code>{`via omniroute → big-pickle (opencode) · requested: auto ·
tokens: 5391 in · 139 out · 5530 total · context: 15 nodes, 50 edges · latency: 5970ms`}</code></pre>

      <p>
        Same architectural note as OKF: <em>the interface is the point.</em>{" "}
        OKF standardises how knowledge moves. OmniRoute standardises how model
        calls move. Both let you defer the &ldquo;which vendor?&rdquo;
        decision until you actually have a reason to care.
      </p>

      <h2>Self-Updating Knowledge</h2>
      <p>
        Because OKF is just files in Git, updates are commits. A BMC sensor
        crossing a threshold, a hospital going on evacuation standby, a Jira
        ticket, or a Slack incident all resolve to the same pipeline:
      </p>
      <pre><code>{`Event → Parser Worker → Generate OKF → Commit → Graph rebuilds`}</code></pre>
      <p>
        At 14:15 IST today, BMC sensor <code>MTH-KRN-04</code> at Kranti Nagar
        read 4.8m against a 4.5m threshold. The parser wrote{" "}
        <code>knowledge/incidents/inc-2026-monsoon.md</code> with{" "}
        <code>impacts</code> edges to Sion Hospital, the BMC water network,
        Kurla Police and the Kurla / Dharavi zones. The graph rebuilt, the
        operator asked a question, and the answer already knew.
      </p>

      <h2>MCP, A2A, OKF — Three Layers, One Stack</h2>
      <ul>
        <li><strong>MCP</strong> — how agents use tools.</li>
        <li><strong>A2A</strong> — how agents collaborate.</li>
        <li><strong>OKF</strong> — how agents remember.</li>
      </ul>

      <h2>Try It</h2>
      <p>
        This blog is a real Next.js app. The{" "}
        <Link href="/demo">/demo page</Link> loads 18 OKF files from{" "}
        <code>knowledge/</code> covering four Mumbai hospitals, the Mithi
        River, three utilities and today&apos;s monsoon incident, materialises
        them into a visual graph, and lets you talk to it. Add a new markdown
        file, refresh, and the graph — and the model&apos;s answers — change
        with it.
      </p>

      <p>
        AI doesn&apos;t need to know everything. It just needs to know where
        knowledge lives.
      </p>
    </article>
  );
}
