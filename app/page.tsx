import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-24">
      <p className="text-xs uppercase tracking-widest text-neutral-500 mb-4">
        A working demo
      </p>
      <h1 className="text-4xl font-semibold tracking-tight mb-4">
        Stop treating AI like a better search engine.
      </h1>
      <p className="text-lg text-neutral-500 mb-10">
        A blog post plus a live smart-city knowledge graph built from Open
        Knowledge Format markdown files.
      </p>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/blog"
          className="px-5 py-2.5 rounded-full bg-black text-white text-sm dark:bg-white dark:text-black"
        >
          Read the post
        </Link>
        <Link
          href="/demo"
          className="px-5 py-2.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-sm"
        >
          Try the live graph
        </Link>
      </div>

      <div className="mt-16 text-sm text-neutral-500">
        <p className="mb-2">Repo layout:</p>
        <pre className="text-xs bg-neutral-50 dark:bg-neutral-900 p-4 rounded border border-neutral-200 dark:border-neutral-800 overflow-x-auto">{`app/
├── blog/page.tsx        the article
├── demo/page.tsx        interactive graph + chat
├── api/graph/route.ts   dump the graph
└── api/chat/route.ts    RAG over OKF subgraph
knowledge/               OKF files (add one, refresh)
lib/okf.ts               parser + graph traversal`}</pre>
      </div>
    </main>
  );
}
