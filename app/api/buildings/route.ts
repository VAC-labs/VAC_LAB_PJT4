import { NextResponse } from "next/server";
import { buildingsByPnu } from "@/lib/server/building";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id")?.trim() || "";
  try {
    return NextResponse.json({ items: await buildingsByPnu(id) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
