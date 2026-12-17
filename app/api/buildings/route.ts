import { NextResponse } from "next/server";
import { buildingDebug, buildingsByPnu } from "@/lib/server/building";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const id = sp.get("id")?.trim() || "";
  try {
    buildingDebug.floors = null;
    const items = await buildingsByPnu(id);
    return NextResponse.json({ items, ...(sp.get("debug") ? { debug: buildingDebug.floors } : {}) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
