import { NextResponse } from "next/server";
import { loadGraph } from "@/lib/okf";

export const runtime = "nodejs";

export async function GET() {
  const graph = loadGraph(true);
  return NextResponse.json(graph);
}
