# Project Sentinel — a working OKF demo

A blog post plus a live smart-city knowledge graph built from Open Knowledge
Format (OKF) markdown files. Companion code for the article
**"Stop Treating AI Like a Better Search Engine: Building an AI-Native Smart
City with OKF."**

## What's in the box

```
app/
├── page.tsx              landing
├── blog/page.tsx         the article
├── demo/page.tsx         interactive graph + chat console
├── api/graph/route.ts    dumps the parsed graph as JSON
└── api/chat/route.ts     streams an AI answer using an OKF subgraph as context
knowledge/                OKF files (11 assets across hospitals, infra, units, zones, incidents)
lib/okf.ts                walks knowledge/, parses front-matter, builds graph, does neighbour traversal
```

The `knowledge/` folder *is* the knowledge base. Add a markdown file with
front-matter and it becomes a node in the graph on the next request. Add a
`depends_on: [something]` field and it becomes an edge.

## Run (local)

```bash
npm install
npm run dev
```

## Run (docker compose — app + omniroute together)

```bash
docker compose up --build
```

This starts two containers:

- `okf-omniroute` — the [OmniRoute](https://omniroute.online) OpenAI-compatible
  gateway on `http://localhost:20128`
- `okf-web` — the Next.js app on `http://localhost:3002`, wired to talk to
  omniroute over the internal docker network at `http://omniroute:20128/v1`
  (override the host port with `WEB_PORT=…`)

First run only: open `http://localhost:20128/dashboard`, connect a provider,
and copy the dashboard key. Then:

```bash
echo "OMNIROUTE_API_KEY=<paste-key>" > .env
docker compose up -d
```

The key is picked up from `.env` at compose time. OmniRoute config persists in
the `omniroute-data` named volume so you only configure it once.

Open `/blog` for the article and `/demo` for the interactive graph and
operator chat.

## AI provider — OmniRoute

The chat route talks to [OmniRoute](https://omniroute.online), a local
OpenAI-compatible gateway that fronts 90+ providers.

1. `npm i -g omniroute && omniroute`
2. Open the dashboard at `http://localhost:20128/dashboard`, connect any
   provider, and copy the dashboard key.
3. `cp .env.local.example .env.local` and paste the key into
   `OMNIROUTE_API_KEY`. Leave `OMNIROUTE_MODEL=auto` or pin a specific
   model string.

The route lives in `app/api/chat/route.ts` and uses
`@ai-sdk/openai-compatible` — swap `baseURL` there if you point at a
different OpenAI-compatible endpoint.

## Try adding knowledge

Create `knowledge/units/fire-brigade-3.md`:

```markdown
---
id: fire-3
type: unit
title: Fire Brigade 3
serves: [zone-riverside]
depends_on: [power-east]
---
```

Refresh `/demo` — new node, new edges, and the chat can now reason about it.
