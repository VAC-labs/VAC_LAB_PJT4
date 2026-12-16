import { NextResponse } from "next/server";
import { searchAddresses } from "@/lib/server/kakao";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const query = new URL(req.url).searchParams.get("query")?.trim() || "";
  if (query.length < 2) return NextResponse.json({ items: [] });
  try {
    return NextResponse.json({ items: await searchAddresses(query) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
