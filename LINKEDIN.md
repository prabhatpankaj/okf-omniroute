![Project Sentinel — an OKF knowledge graph for Mumbai monsoon response](./public/hero.svg)

# Stop treating AI like a better search engine

*Why the next AI architecture is not a bigger context window, but a knowledge graph anyone can read — a working demo built around a Mumbai monsoon.*

---

For the last two years, most teams shipping "AI features" have quietly landed on the same recipe:

1. Chunk every document you own.
2. Push the chunks into a vector database.
3. On every question, run semantic search.
4. Stuff the top-k results into a system prompt.
5. Pray.

It works on toy demos. It falls apart the moment your organization looks like an actual organization — with owners, dependencies, deployments, incidents, and a history that matters.

I spent a weekend building an end-to-end demo of a different approach — one that swaps embeddings for a **live knowledge graph built out of plain Markdown files**. Google calls the format **Open Knowledge Format (OKF)**. I think it's the most under-hyped piece of AI infrastructure of the year.

Here's what I built, why it matters, and how you can run it in one `docker compose up`.

---

## The problem, in one prompt

Imagine you're staring at the Mumbai city operations centre. It's 2 PM on July 23rd. The Mithi River is 30 cm over threshold. High tide is at 3:40 PM. An operator asks:

> "If the Mithi crosses the danger mark tonight, which hospitals are most at risk, and what should we do?"

The traditional RAG stack tries to answer that with cosine similarity. It retrieves documents that *sound like* the question. Hospital PDFs. Old incident reports. A press release about the 2005 floods. Then it hopes a language model can figure out how any of them relate to each other.

That's the wrong tool for the job. The question isn't about similarity — it's about **dependency**. Which hospitals depend on which power grid? Which power grid feeds a substation in the flood zone? Which zone does that substation actually cover? Which shelter has an independent generator?

Those are edges in a graph. Not chunks in a vector store.

---

## The traditional stack

```
   Data Sources
        │
        ▼
    Vector DB
        │
        ▼
       LLM
```

Missing from that picture:

- **Ownership** — who runs KEM vs Lilavati?
- **Relationships** — Sion Hospital → BMC Water → Bhandup treatment plant.
- **History** — was this system evacuated last monsoon?
- **Incident lineage** — this alert was triggered by that sensor.
- **Cost** — you're pushing 50k–200k tokens per question.

---

## The OKF stack

Instead:

```
       Events
   (sensors, commits, alerts)
            │
            ▼
     Parser Worker
            │
            ▼
    OKF Markdown files
     (nodes + links)
            │
            ▼
     Knowledge Graph
    (loaded in memory)
            │
            ▼
   Subgraph traversal
     (2–6k tokens)
            │
            ▼
           LLM
```

One extra step, and the whole cost curve inverts.

---

## What is OKF, in 30 seconds

OKF isn't a database. Isn't a protocol. Isn't an SDK.

It's a convention: **every piece of organizational knowledge lives as a Markdown file with a YAML front-matter header, and links to other files by id.** Every file is a node. Every link is an edge.

Here's a real file from the demo:

```markdown
---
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
and floods almost every monsoon — the ground floor was submerged in
July 2005. Serves the densely populated Kurla / Dharavi belt.
```

That's the entire schema. Human-readable. Git-versionable. Parseable by any language in fifty lines.

The comparison people are making right now:

- **MCP** — how agents use tools.
- **A2A** — how agents collaborate.
- **OKF** — how agents remember.

---

## Project Sentinel: Mumbai monsoon in a graph

I modelled a slice of Mumbai's monsoon response as OKF files:

```
knowledge/
├── hospitals/       KEM · Sion · Nair · Lilavati
├── infrastructure/  Tata Power (island) · Adani (suburbs) · BMC Water
├── units/           108 Ambulance · Kurla Police · BMC Rescue · Kurla Shelter
├── zones/           Kurla · Dharavi · Bandra · Sion · Parel · Mithi Basin
└── incidents/       Mithi flood alert — 23 July 2026
```

18 files. 50 relationships. Real dependencies — Sion Hospital runs on **Tata Power** (island city grid), Lilavati runs on **Adani Electricity** (suburbs, independent feed). A Tata substation trip in Parel does not take Lilavati down. That's the kind of nuance a vector store cannot represent, but a graph makes trivial.

Here's the retrieval trace when the operator asks about a Mithi flood:

```
zone-mithi-basin
    ├── impacts → hospital-sion             (800m from the river)
    ├── impacts → water-bmc
    │              ├── serves → hospital-kem
    │              ├── serves → hospital-nair
    │              └── serves → hospital-lilavati
    ├── impacts → zone-kurla
    │              ├── served-by → unit-108-mumbai
    │              └── served-by → unit-police-kurla
    └── impacts → zone-dharavi
                   └── served-by → shelter-kurla-school
```

Every node in that traversal ends up in the LLM prompt. Nothing else. **6k tokens instead of 200k.**

---

## The whole retrieval layer, in real code

No vector DB. No embedding pipeline. No Neo4j (yet).

```ts
export function loadGraph(): OKFGraph {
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
}
```

The chat route is equally small — search the graph, expand one hop, inject the subgraph as the system prompt, call the model:

```ts
const graph = loadGraph();
const hits = search(graph, userText);
const context = subgraphContext(
  hits.flatMap((h) => neighbors(graph, h.id, 1)),
  graph,
);

const res = await fetch("http://omniroute:20128/v1/chat/completions", {
  method: "POST",
  headers: { Authorization: `Bearer ${OMNIROUTE_API_KEY}` },
  body: JSON.stringify({
    model: "auto",
    messages: [
      { role: "system", content: `Use ONLY this OKF context:\n${context}` },
      ...history,
    ],
  }),
});
```

## Why OmniRoute sits between the app and the LLM

That endpoint at `http://omniroute:20128/v1` isn't Claude, or OpenAI, or Gemini directly. It's [**OmniRoute**](https://omniroute.online) — a local, OpenAI-compatible gateway that fronts 90+ providers. It runs as its own container beside the app. I chose it because hard-wiring an app to a single vendor creates two problems on day one: you burn your own credit-card keys during development, and you can't A/B a second provider without touching code.

What OmniRoute gives you for free in this stack:

- **One base URL, forever.** The app talks to `http://omniroute:20128/v1`. Swap Claude for Gemini for a self-hosted Llama by connecting a different provider in the dashboard — zero code change.
- **`model: "auto"`.** OmniRoute picks the best-available connected provider per request. In this demo, one call resolved to `big-pickle` via `opencode`; the next to `claude-sonnet-4.6` via `auggie`. The app never knows.
- **Zero-cost free tiers.** The dashboard exposes free provider tiers (DuckDuckGo, OpenRouter free models, and others) so early development runs on $0.
- **Built-in observability.** Every request is logged with resolved model, provider, tokens, latency and cost at `/dashboard/logs`. No wrapper SDK required.
- **Local-first.** No data leaves your machine unless you deliberately connect a hosted provider.

Underneath every assistant answer in the demo, the app prints the actual routing decision:

```
via omniroute → big-pickle (opencode) · requested: auto ·
tokens: 5391 in · 139 out · 5530 total · context: 15 nodes, 50 edges · latency: 5970ms
```

Same architectural note as OKF — *the interface is the point.* OKF standardises how knowledge moves. OmniRoute standardises how model calls move. Both let you defer the "which vendor?" question until you actually have a reason to care.

---

## Architecture — everything in one docker compose

```
    docker compose up
            │
            ▼
    ┌───────────────────────────────┐
    │  okf-web    (Next.js, :3002)  │
    │  ─ /demo    react-flow graph  │
    │  ─ /blog    the article       │
    │  ─ /api/*   graph + chat      │
    └──────────────┬────────────────┘
                   │  http://omniroute:20128/v1
                   ▼
    ┌───────────────────────────────┐
    │  okf-omniroute      (:20128)  │
    │  ─ dashboard, logs, keys      │
    │  ─ 90+ provider adapters      │
    │  ─ auto model routing         │
    └───────────────────────────────┘
```

Two containers. One shared network. No cloud dependency. First run installs OmniRoute, you open the dashboard, connect a free provider, copy the key into `.env`, restart the web container. Done.

---

## The result

Question: *"Which hospitals will be affected if the Mithi River floods, and why?"*

Answer (streamed back from the demo):

> Based on the OKF context, **LTMG Sion Hospital** [hospital-sion] is the hospital most at risk. It is located directly in the flood-prone Mithi River Basin [zone-mithi-basin], sits only 800m from the river, and has a history of flooding [flood-vulnerable tag]. The active incident [inc-2026-monsoon] explicitly lists it as impacted.
>
> Other hospitals (KEM, Nair, Lilavati) are not in the direct flood zone but are **indirectly at risk** because they all depend on the BMC water supply [water-bmc], which is also listed as impacted by the river overflow.

Footer telemetry the app prints under every answer:

```
via omniroute → big-pickle (opencode) · requested: auto ·
tokens: 5391 in · 139 out · 5530 total · context: 15 nodes, 50 edges · latency: 5970ms
```

No hallucinations. Cites node ids. Under 6k tokens. Answers in seconds.

---

## Why this matters beyond a demo

The pattern generalises brutally well:

| Domain            | Nodes                                | Edges                                          |
|-------------------|--------------------------------------|------------------------------------------------|
| Engineering org   | Services, APIs, teams, deployments   | `owned_by`, `calls`, `depends_on`, `deployed_by` |
| Hospital network  | Wards, doctors, equipment, suppliers | `staffed_by`, `powered_by`, `serves`           |
| SaaS company      | Customers, incidents, features       | `affected_by`, `owned_by`, `blocked_by`        |
| A codebase        | Files, functions, classes            | `imports`, `calls`, `tests`                    |

Whatever your organization does, **there is a graph in it right now, hiding in Confluence pages, Jira tickets, and tribal knowledge.** OKF gives you a way to write it down, version it in Git, and let AI agents traverse it — without inventing a proprietary schema.

The interesting shift isn't the format. It's the recognition that **AI doesn't need to know everything. It needs to know where knowledge lives.**

---

## Cost curve, from an engineer's angle

| Approach                         | Tokens per question |
|----------------------------------|---------------------|
| Stuff the whole repo             | 100k – 500k         |
| Vector RAG                       | 10k – 20k           |
| **OKF + graph traversal**        | **1k – 6k**         |

At scale, that's the difference between "we can afford AI" and "we can't."

---

## Try it

Full working repo, one command:

```bash
git clone <this-repo>
cd okf
docker compose up --build
```

Then visit `http://localhost:3002/demo`, open the OmniRoute dashboard at `http://localhost:20128/dashboard` (default password `CHANGEME`), connect any free provider, drop the key into `.env`, restart. Ask it anything.

Add a new Markdown file to `knowledge/`, refresh, and the graph — and the model's answers — change with it.

---

## Where I think this goes next

The interesting future is the **union** of:

- **Git** — where code lives.
- **OKF** — where organizational knowledge lives.
- **MCP** — how agents reach out to tools.
- **A2A** — how agents talk to each other.

Once your OKF graph is fed by your deployments, your incident tracker, your Slack, and your observability, an agent can answer questions your best engineers can only answer with a war-room call:

- Which services will break if we roll back this deploy?
- Who was on-call the last time Kafka went down in the recruiter pod?
- Which customer contracts include the feature we're about to deprecate?

That's not a bigger context window. That's a living memory.

---

*If this resonated, I'd love to hear what you're using OKF or knowledge graphs for. The full repo — Next.js + React Flow + OmniRoute + Docker Compose — is public.*
