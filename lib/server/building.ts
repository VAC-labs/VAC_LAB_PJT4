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
    if (res.status !== 429 && res.status < 500) break;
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
  /** 건축물대장 층별개요 (예: "지상 2층 : 주택") */
  floorUses: string[];
}

const FLOOR_ORDER: Record<string, number> = { 지하: 0, 지상: 1, 옥탑: 2 };

/** 층별개요 → 관리번호(mgmBldrgstPk)별 "지상 2층 : 주택" 목록 */
function floorUsesByBuilding(rows: any[]) {
  const map = new Map<string, Map<string, { gb: string; no: number; uses: string[] }>>();
  for (const r of rows) {
    const pk = clean(r.mgmBldrgstPk) || clean(r.dongNm);
    const gb = clean(r.flrGbCdNm) || "지상";
    const no = Math.abs(Number(r.flrNo) || 0);
    const use = clean(r.etcPurps) || clean(r.mainPurpsCdNm);
    if (!map.has(pk)) map.set(pk, new Map());
    const floors = map.get(pk)!;
    const key = `${gb}|${no}`;
    if (!floors.has(key)) floors.set(key, { gb, no, uses: [] });
    const f = floors.get(key)!;
    if (use && !f.uses.includes(use)) f.uses.push(use);
  }
  const out = new Map<string, string[]>();
  for (const [pk, floors] of map) {
    const list = [...floors.values()].sort((a, b) => {
      const g = (FLOOR_ORDER[a.gb] ?? 1) - (FLOOR_ORDER[b.gb] ?? 1);
      if (g) return g;
      return a.gb === "지하" ? b.no - a.no : a.no - b.no; // 지하는 깊은 층부터
    });
    out.set(pk, list.map((f) => `${f.gb} ${f.no}층 : ${f.uses.join(", ") || "-"}`));
  }
  return out;
}

/** 표제부 → 동별 건물 정보 (주건축물 먼저, 연면적 큰 순) */
export const buildingDebug: { floors: unknown } = { floors: null };

/** 층별개요 응답 형태 확인용 */
export async function probeFloors(pnu: string) {
  const key = process.env.DATA_GO_KR_KEY || "";
  const p = parsePnu(pnu);
  const base = { serviceKey: key, sigunguCd: p.bcode.slice(0, 5), bjdongCd: p.bcode.slice(5, 10), platGbCd: p.mountain ? "1" : "0", bun: p.bun, ji: p.ji };
  const variants: Record<string, string>[] = [
    { _type: "json", numOfRows: "10", pageNo: "1" },
    { numOfRows: "10", pageNo: "1" },
    { _type: "json", numOfRows: "100", pageNo: "1" },
  ];
  const out = [];
  for (const v of variants) {
    const res = await fetch(`${HUB}/getBrFlrOulnInfo?${new URLSearchParams({ ...base, ...v })}`, { cache: "no-store" });
    const t = await res.text();
    out.push({ v, status: res.status, len: t.length, head: t.slice(0, 300) });
  }
  return out;
}

export async function buildingsByPnu(pnu: string): Promise<BuildingItem[]> {
  const [titles, floorRows] = await Promise.all([
    callAll("getBrTitleInfo", pnu),
    callAll("getBrFlrOulnInfo", pnu).catch((e) => {
      console.error("층별개요", e);
      buildingDebug.floors = String((e as Error).message);
      return [] as any[];
    }),
  ]);
  if (!buildingDebug.floors || Array.isArray(floorRows) && floorRows.length) buildingDebug.floors = { count: floorRows.length, first: floorRows[0] || null, titlePk: titles[0]?.mgmBldrgstPk };
  const floors = floorUsesByBuilding(floorRows);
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
      floorUses: floors.get(clean(t.mgmBldrgstPk)) || floors.get(clean(t.dongNm)) || [],
    };
  });
  items.sort((a, b) => Number(b.main) - Number(a.main) || (b.area || 0) - (a.area || 0));
  return items.map(({ main: _main, ...rest }) => rest);
}
