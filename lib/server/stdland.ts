/**
 * 공공데이터포털 「국토교통부_표준지공시지가」(15004246, odcloud) — 주위환경 항목 조회
 * 브이월드 표준지 자료에는 주위환경이 없어 이 API에서 PNU로 찾음. 활용신청 필요 (DATA_GO_KR_KEY)
 */
const DATASETS = [
  { year: "2026", uddi: "0a2867b6-d9a1-4241-8e6e-9ee7bc812a75" },
  { year: "2025", uddi: "01973cce-ea26-46eb-b5f3-f5c264864cc7" },
];
const PNU_COLUMNS = ["토지대장번호(PNU)", "토지대장 번호(PNU)"];

export async function standardLandEnvironment(pnu: string) {
  const key = process.env.DATA_GO_KR_KEY;
  if (!key) throw new Error("DATA_GO_KR_KEY 환경변수가 없습니다.");
  let lastError = "";
  for (const ds of DATASETS) {
    for (const col of PNU_COLUMNS) {
      const q = new URLSearchParams({ page: "1", perPage: "5", returnType: "JSON", serviceKey: key });
      q.set(`cond[${col}::EQ]`, pnu);
      const res = await fetch(`https://api.odcloud.kr/api/15004246/v1/uddi:${ds.uddi}?${q}`, { cache: "no-store" });
      const text = await res.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        lastError = text.replace(/\s+/g, " ").slice(0, 120);
        continue;
      }
      if (res.status === 401 || res.status === 403 || json?.code === -4 || /등록되지 않은|인증/.test(json?.msg || "")) {
        throw new Error("표준지공시지가(15004246) 활용신청이 필요합니다.");
      }
      if (!res.ok) {
        lastError = json?.msg || `HTTP ${res.status}`;
        continue;
      }
      const rows: any[] = json?.data || [];
      // 조건 검색이 무시되면 다른 필지가 오므로 PNU 일치 확인
      const row = rows.find((r) => PNU_COLUMNS.some((c) => String(r[c] ?? "") === pnu));
      if (!row) {
        if (rows.length && Number(json?.matchCount) === Number(json?.totalCount)) lastError = "조건 검색 미지원";
        continue;
      }
      const env = String(row["주위환경"] ?? row["주위환경명"] ?? "").trim();
      const etc = String(row["주위환경_기타"] ?? "").trim();
      return { environment: env && env !== "기타" ? env : etc || env, year: ds.year, row };
    }
  }
  if (lastError) throw new Error(`표준지공시지가(15004246): ${lastError}`);
  return null;
}
