import { parsePnu } from "@/lib/pnu";

const HUB = "https://apis.data.go.kr/1613000/BldRgstHubService";

async function call(op: string, pnu: string, extra: Record<string, string> = {}) {
  const key = process.env.DATA_GO_KR_KEY;
  if (!key) throw new Error("DATA_GO_KR_KEY 환경변수가 없습니다.");
  const p = parsePnu(pnu);
  const q = new URLSearchParams({
    serviceKey: key,
    sigunguCd: p.bcode.slice(0, 5),
    bjdongCd: p.bcode.slice(5, 10),
    platGbCd: p.mountain ? "1" : "0",
    bun: p.bun,
    ji: p.ji,
    _type: "json",
    numOfRows: "100",
    pageNo: "1",
    ...extra,
  });
  let res: Response | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    res = await fetch(`${HUB}/${op}?${q}`, { next: { revalidate: 86400 } });
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
  }
  if (res?.status === 429) throw new Error("건축물대장 조회 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.");
  if (!res || !res.ok) throw new Error(`건축물대장 조회 실패 (${res?.status})`);
  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`건축물대장 응답 오류: ${text.slice(0, 120)}`);
  }
  const body = json?.response?.body;
  const items = body?.items?.item;
  const list = !items ? [] : Array.isArray(items) ? items : [items];
  return { list, total: Number(body?.totalCount || list.length) };
}

async function callAll(op: string, pnu: string) {
  const first = await call(op, pnu);
  const all = [...first.list];
  const pages = Math.min(Math.ceil(first.total / 100), 20);
  for (let p = 2; p <= pages; p++) all.push(...(await call(op, pnu, { pageNo: String(p) })).list);
  return all;
}

const clean = (s: unknown) => String(s ?? "").trim();
const num = (v: unknown) => (v === undefined || v === null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

export interface BuildingItem {
  name: string;
  classification: string;
  area: number | null;
  structure: string;
  roof: string;
  usage: string;
  ground: number | null;
  underground: number | null;
  height: number | null;
  approval: string;
}

/** 표제부 → 동별 건물 정보 (주건축물 먼저, 연면적 큰 순) */
export async function buildingsByPnu(pnu: string): Promise<BuildingItem[]> {
  const titles = await callAll("getBrTitleInfo", pnu);
  const items = titles.map((t: any): BuildingItem & { main: boolean } => {
    const apr = clean(t.useAprDay);
    return {
      main: clean(t.mainAtchGbCdNm) !== "부속건축물",
      name: clean(t.dongNm) || clean(t.bldNm) || "주건축물",
      classification: clean(t.mainAtchGbCdNm),
      area: num(t.totArea),
      structure: clean(t.strctCdNm) || clean(t.etcStrct),
      roof: clean(t.roofCdNm) && clean(t.roofCdNm) !== "기타지붕" ? clean(t.roofCdNm) : clean(t.etcRoof) || clean(t.roofCdNm),
      usage: clean(t.mainPurpsCdNm) || clean(t.etcPurps),
      ground: num(t.grndFlrCnt),
      underground: num(t.ugrndFlrCnt),
      height: num(t.heit) || null,
      approval: apr.length === 8 ? `${apr.slice(0, 4)}-${apr.slice(4, 6)}-${apr.slice(6, 8)}` : apr,
    };
  });
  items.sort((a, b) => Number(b.main) - Number(a.main) || (b.area || 0) - (a.area || 0));
  return items.map(({ main: _main, ...rest }) => rest);
}
