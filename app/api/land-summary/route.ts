import { NextResponse } from "next/server";
import { landCharacteristics, landUses } from "@/lib/server/vworld";
import { nearestBusStop } from "@/lib/server/kakao";
import { parsePnu } from "@/lib/pnu";

export const dynamic = "force-dynamic";

const USE_DESC: [RegExp, string][] = [
  [/아파트/, "아파트"],
  [/연립/, "연립주택"],
  [/다세대/, "다세대주택"],
  [/단독/, "단독주택"],
  [/주상/, "주상복합 건물"],
  [/상업/, "근린생활시설 및 상업용 건물"],
  [/업무/, "업무용 건물"],
  [/공업|공장/, "공장"],
  [/전|답|과수|목장/, "농경지"],
  [/임야/, "임야"],
];

/** 본건 토지특성(용도지역·이용상황)으로 주위환경 문구 구성 */
function environmentText(zone: string, use: string) {
  const desc = USE_DESC.find(([re]) => re.test(use))?.[1] || use;
  if (!zone && !desc) return null;
  return `${zone ? zone + " 내 " : ""}${desc ? desc + " 등이 소재하는 지대" : "지대"}`;
}

async function settle<T>(p: Promise<T>, label: string, errors: string[]): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    errors.push(`${label}: ${(e as Error).message}`);
    return null;
  }
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const pnu = sp.get("pnu")?.trim() || "";
  const lat = sp.get("lat");
  const lon = sp.get("lon");
  try {
    parsePnu(pnu);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  const errors: string[] = [];
  const [chr, uses, bus] = await Promise.all([
    settle(landCharacteristics(pnu), "토지특성", errors),
    settle(landUses(pnu), "토지이용계획", errors),
    lat && lon ? settle(nearestBusStop(lon, lat), "버스정류장", errors) : Promise.resolve(undefined),
  ]);

  const zone = String(chr?.prposArea1Nm || "");
  const use = String(chr?.ladUseSittnNm || "");
  const text = chr ? environmentText(zone, use) : null;
  const planning = uses?.length
    ? uses.map((u) => (u.relation && u.relation !== "포함" ? `${u.name}(${u.relation})` : u.name)).join(", ")
    : null;

  return NextResponse.json({
    characteristics: chr
      ? {
          tpgrphFrmCodeNm: chr.tpgrphFrmCodeNm || "",
          tpgrphHgCodeNm: chr.tpgrphHgCodeNm || "",
          ladUseSittnNm: chr.ladUseSittnNm || "",
          roadSideCodeNm: chr.roadSideCodeNm || "",
        }
      : null,
    environment: text ? { text, pnu, year: String(chr?.stdrYear || ""), zone, usage: use } : null,
    planning,
    bus: bus ?? null,
    busChecked: bus !== undefined && !errors.some((e) => e.startsWith("버스정류장")),
    errors,
  });
}
