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
