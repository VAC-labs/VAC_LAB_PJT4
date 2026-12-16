import { NextResponse } from "next/server";
import { landPrice } from "@/lib/server/vworld";
import { parsePnu } from "@/lib/pnu";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id")?.trim() || "";
  try {
    parsePnu(id);
    const price = await landPrice(id);
    if (!price?.value) return NextResponse.json({ price: null, message: "개별공시지가 자료가 없습니다." });
    return NextResponse.json({ price: price.value, year: price.year });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
