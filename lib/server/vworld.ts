const VW = "https://api.vworld.kr/ned/data";

async function call(path: string, params: Record<string, string>) {
  const key = process.env.VWORLD_KEY;
  if (!key) throw new Error("VWORLD_KEY 환경변수가 없습니다.");
  const q = new URLSearchParams({
    key,
    domain: process.env.VWORLD_DOMAIN || "",
    format: "json",
    numOfRows: "100",
    pageNo: "1",
    ...params,
  });
  // 오류 응답이 하루 동안 캐시되지 않도록 성공 여부와 관계없이 매번 조회
  const res = await fetch(`${VW}/${path}?${q}`, { cache: "no-store" });
  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`브이월드 ${path} 응답 오류 (${res.status}): ${text.replace(/\s+/g, " ").slice(0, 160)}`);
  }
  if (!res.ok) throw new Error(`브이월드 ${path} 실패 (${res.status})`);
  // 인증키·도메인 오류는 HTTP 200 + response.status=ERROR 로 옴
  const err = json?.response?.error || (json?.response?.status === "ERROR" ? json.response : null);
  if (err) throw new Error(`브이월드 ${path}: ${err.text || err.code || JSON.stringify(err).slice(0, 160)}`);
  return json;
}

function fields(json: any, root: string): any[] {
  const node = json?.[root];
  if (!node) {
    // 예상한 형식이 아니면 원문 일부를 보여 원인 확인
    throw new Error(`브이월드 응답 형식 확인 필요: ${JSON.stringify(json).slice(0, 200)}`);
  }
  // 인증키·도메인 오류는 결과 안의 resultCode/resultMsg 로도 옴
  if (node.resultCode && !["", "0", "00", "INFO-000", "NORMAL_SERVICE"].includes(String(node.resultCode))) {
    throw new Error(`브이월드 ${root}: ${node.resultMsg || node.resultCode} (${node.resultCode})`);
  }
  const f = node.field;
  if (!f) return [];
  return Array.isArray(f) ? f : [f];
}

function latest<T extends { stdrYear?: string }>(rows: T[]): T | null {
  if (!rows.length) return null;
  return [...rows].sort((a, b) => Number(b.stdrYear || 0) - Number(a.stdrYear || 0))[0];
}

/** 토지특성 (원본 필드명 그대로: tpgrphFrmCodeNm, tpgrphHgCodeNm, ladUseSittnNm, roadSideCodeNm …) */
export async function landCharacteristics(pnu: string) {
  const json = await call("getLandCharacteristics", { pnu });
  return latest(fields(json, "landCharacteristicss"));
}

/** 토지이용계획 (용도지역·지구·구역 등) */
export async function landUses(pnu: string) {
  const json = await call("getLandUseAttr", { pnu });
  const rows = fields(json, "landUses");
  const seen = new Set<string>();
  const out: { name: string; relation: string }[] = [];
  for (const r of rows) {
    const name = r.prposAreaDstrcCodeNm as string;
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({ name, relation: (r.cnflcAtNm as string) || "" });
  }
  return out;
}

/** 개별공시지가 (최신 연도) */
export async function landPrice(pnu: string) {
  const json = await call("getIndvdLandPriceAttr", { pnu });
  const row = latest(fields(json, "indvdLandPrices"));
  if (!row) return null;
  return { value: Number(row.pblntfPclnd), year: String(row.stdrYear) };
}

/* ───────── 연속지적도 (2D 데이터 API) ───────── */

export interface Parcel {
  pnu: string;
  jibun: string;
  rings: [number, number][][];
}

function vworldBase() {
  const key = process.env.VWORLD_KEY;
  if (!key) throw new Error("VWORLD_KEY 환경변수가 없습니다.");
  return { key, domain: process.env.VWORLD_DOMAIN || "" };
}

function toRings(geom: any): [number, number][][] {
  if (!geom) return [];
  const polys: number[][][][] = geom.type === "MultiPolygon" ? geom.coordinates : geom.type === "Polygon" ? [geom.coordinates] : [];
  return polys.map((p) => p[0].map(([x, y]) => [x, y] as [number, number]));
}

async function cadastral(params: Record<string, string>): Promise<Parcel[]> {
  const q = new URLSearchParams({
    service: "data",
    version: "2.0",
    request: "GetFeature",
    data: "LP_PA_CBND_BUBUN",
    ...vworldBase(),
    geometry: "true",
    attribute: "true",
    format: "json",
    crs: "EPSG:4326",
    size: "1000",
    ...params,
  });
  const res = await fetch(`https://api.vworld.kr/req/data?${q}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`브이월드 지적도 실패 (${res.status})`);
  const json = await res.json();
  const r = json?.response;
  if (r?.status === "NOT_FOUND") return [];
  if (r?.status && r.status !== "OK") throw new Error(`브이월드 지적도: ${r?.error?.text || r.status}`);
  return (r?.result?.featureCollection?.features || []).map((f: any) => ({
    pnu: String(f.properties?.pnu || ""),
    jibun: String(f.properties?.jibun || ""),
    rings: toRings(f.geometry),
  }));
}

export async function parcelByPnu(pnu: string) {
  return (await cadastral({ attrFilter: `pnu:=:${pnu}`, size: "1" }))[0] || null;
}

/** 경위도 범위 안의 필지 (최대 1000) */
export async function parcelsInBox(minx: number, miny: number, maxx: number, maxy: number) {
  return cadastral({ geomFilter: `BOX(${minx},${miny},${maxx},${maxy})` });
}

/* ───────── 표준지공시지가 ───────── */

export interface StandardLand {
  pnu: string;
  props: Record<string, unknown>;
  point: [number, number] | null;
}

/** 표준지공시지가 WFS (도형 + 속성). bbox = 경위도 */
export async function standardLandsInBox(minx: number, miny: number, maxx: number, maxy: number): Promise<StandardLand[]> {
  const q = new URLSearchParams({
    ...vworldBase(),
    typename: "dt_d152",
    bbox: `${miny},${minx},${maxy},${maxx},EPSG:4326`,
    maxFeatures: "1000",
    srsName: "EPSG:4326",
    output: "application/json",
  });
  const res = await fetch(`https://api.vworld.kr/ned/wfs/getReferLandPriceWFS?${q}`, { cache: "no-store" });
  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`표준지 WFS 응답 오류 (${res.status}): ${text.replace(/\s+/g, " ").slice(0, 160)}`);
  }
  const err = json?.response?.error;
  if (err) throw new Error(`표준지 WFS: ${err.text || err.code}`);
  return (json?.features || []).map((f: any) => {
    const rings = toRings(f.geometry);
    let point: [number, number] | null = null;
    if (f.geometry?.type === "Point") point = f.geometry.coordinates;
    else if (rings[0]?.length) {
      const r = rings[0];
      point = [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
    }
    // WFS 좌표가 (위도, 경도) 순서로 오면 뒤집기
    if (point && point[0] < 90 && point[1] > 90) point = [point[1], point[0]];
    const props = f.properties || {};
    return { pnu: String(props.pnu || props.PNU || ""), props, point };
  });
}

/** 표준지공시지가 속성 (법정동 단위, 최신 연도) */
export async function standardLandAttrs(ldCode: string) {
  const year = new Date().getFullYear();
  for (const stdrYear of [String(year), String(year - 1), String(year - 2)]) {
    const json = await call("getReferLandPriceAttr", { ldCode, stdrYear, numOfRows: "1000" });
    const rows = fields(json, "referLandPrices");
    if (rows.length) return rows;
  }
  return [];
}
