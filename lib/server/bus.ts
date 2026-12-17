import { distanceMeters } from "@/lib/geo";

export const busDebug: { last: string } = { last: "" };

/**
 * 반경 내 가장 가까운 버스정류장 (직선거리, m)
 * - 서울: 서울특별시_정류소정보조회 서비스 (getStationByPos)
 * - 그 외: 국토교통부_(TAGO)_버스정류소정보 (getCrdntPrxmtSttnList)
 * 두 API 모두 공공데이터포털 DATA_GO_KR_KEY 로 활용신청 필요
 */
export async function nearestBusStop(lon: number, lat: number, inSeoul: boolean) {
  const key = process.env.DATA_GO_KR_KEY;
  if (!key) throw new Error("DATA_GO_KR_KEY 환경변수가 없습니다.");
  let stops: { name: string; lon: number; lat: number }[] = [];
  for (let attempt = 0; ; attempt++) {
    try {
      stops = inSeoul ? await seoul(key, lon, lat) : await tago(key, lon, lat);
      break;
    } catch (e) {
      // TAGO "가용한 세션이 존재하지 않습니다" 등 일시 오류는 잠시 후 재시도
      if (attempt >= 2 || !/세션|session|timeout|일시/i.test((e as Error).message)) throw e;
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  const near = stops
    .filter((s) => Number.isFinite(s.lon) && Number.isFinite(s.lat))
    .map((s) => ({ name: s.name, distance: distanceMeters([lon, lat], [s.lon, s.lat]) }))
    .sort((a, b) => a.distance - b.distance);
  return near[0] || null;
}

async function readJson(res: Response, label: string) {
  const text = await res.text();
  busDebug.last = `${res.status} ${text.slice(0, 600)}`;
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  if (parsed !== undefined) {
    if (res.status === 401 || res.status === 403 || /서비스키|SERVICE_KEY/i.test(String(parsed?.message || parsed?.error || ""))) {
      throw new Error(`${label}: ${parsed?.message || "인증 실패"} (공공데이터포털 활용신청 필요)`);
    }
    return parsed;
  }
  {
    const msg = text.match(/<returnAuthMsg>([^<]+)/)?.[1] || text.match(/<errMsg>([^<]+)/)?.[1] || text.replace(/\s+/g, " ").slice(0, 120);
    throw new Error(`${label} 응답 오류: ${msg}${/SERVICE_KEY|NOT_REGISTERED|ACCESS_DENIED/i.test(text) ? " (공공데이터포털 활용신청 필요)" : ""}`);
  }
}

async function seoul(key: string, lon: number, lat: number) {
  const q = new URLSearchParams({ serviceKey: key, tmX: String(lon), tmY: String(lat), radius: "500", resultType: "json" });
  const res = await fetch(`http://ws.bus.go.kr/api/rest/stationinfo/getStationByPos?${q}`, { cache: "no-store" });
  const json = await readJson(res, "서울 버스정류소");
  const head = json?.msgHeader;
  if (head && !["0", "4"].includes(String(head.headerCd))) {
    throw new Error(`서울 버스정류소: ${head.headerMsg || head.headerCd}${/등록|인증|key/i.test(head.headerMsg || "") ? " (공공데이터포털 '서울특별시_정류소정보조회 서비스' 활용신청 필요)" : ""}`);
  }
  const list = json?.msgBody?.itemList || [];
  return (Array.isArray(list) ? list : [list]).map((s: any) => ({ name: String(s.stationNm || ""), lon: Number(s.gpsX), lat: Number(s.gpsY) }));
}

async function tago(key: string, lon: number, lat: number) {
  const q = new URLSearchParams({ serviceKey: key, gpsLati: String(lat), gpsLong: String(lon), numOfRows: "100", pageNo: "1", _type: "json" });
  const res = await fetch(`https://apis.data.go.kr/1613000/BusSttnInfoInqireService/getCrdntPrxmtSttnList?${q}`, { cache: "no-store" });
  const json = await readJson(res, "버스정류소(TAGO)");
  const head = json?.response?.header;
  if (head && String(head.resultCode) !== "00") throw new Error(`버스정류소(TAGO): ${head.resultMsg || head.resultCode}`);
  const items = json?.response?.body?.items?.item;
  const list = !items ? [] : Array.isArray(items) ? items : [items];
  return list.map((s: any) => ({ name: String(s.nodenm || ""), lon: Number(s.gpslong), lat: Number(s.gpslati) }));
}
