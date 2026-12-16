import { makePnu } from "@/lib/pnu";

const KAKAO = "https://dapi.kakao.com/v2/local";

function headers() {
  const key = process.env.KAKAO_REST_KEY;
  if (!key) throw new Error("KAKAO_REST_KEY 환경변수가 없습니다.");
  return { Authorization: `KakaoAK ${key}` };
}

const SIDO: Record<string, string> = {
  서울: "서울특별시", 부산: "부산광역시", 대구: "대구광역시", 인천: "인천광역시", 광주: "광주광역시",
  대전: "대전광역시", 울산: "울산광역시", 세종특별자치시: "세종특별자치시", 세종: "세종특별자치시",
  경기: "경기도", 강원특별자치도: "강원특별자치도", 강원: "강원특별자치도", 충북: "충청북도", 충남: "충청남도",
  전북특별자치도: "전북특별자치도", 전북: "전북특별자치도", 전남: "전라남도", 경북: "경상북도", 경남: "경상남도",
  제주특별자치도: "제주특별자치도", 제주: "제주특별자치도",
};

/** 카카오의 축약 시도명(서울, 경기 …)을 정식 명칭으로 */
function fullSido(addr: string) {
  const [first, ...rest] = addr.split(" ");
  return [SIDO[first] ?? first, ...rest].join(" ");
}

export interface AddressItem {
  /** PNU */
  id: string;
  /** 지번 주소 (예: 서울특별시 서초구 방배동 908-28) */
  parcel: string;
  /** 도로명 주소 */
  road: string;
  title: string;
  x: string;
  y: string;
}

async function get(path: string, params: Record<string, string>) {
  const res = await fetch(`${KAKAO}/${path}?${new URLSearchParams(params)}`, { headers: headers(), cache: "no-store" });
  if (res.status === 401 || res.status === 403) throw new Error("카카오 REST API 키를 확인해 주세요.");
  if (!res.ok) throw new Error(`카카오 주소검색 실패 (${res.status})`);
  return res.json();
}

function toItem(doc: any): AddressItem | null {
  const a = doc?.address;
  if (!a?.b_code || !a.main_address_no) return null;
  const parcel = fullSido(a.address_name);
  const road = doc.road_address?.address_name ? fullSido(doc.road_address.address_name) : "";
  const building = doc.road_address?.building_name || "";
  return {
    id: makePnu(a.b_code, a.mountain_yn === "Y", a.main_address_no, a.sub_address_no || "0"),
    parcel,
    road,
    title: building ? `${parcel} (${building})` : parcel,
    x: String(doc.x),
    y: String(doc.y),
  };
}

/** 주소 검색 (지번·도로명). 결과가 없으면 장소명(건물명)으로 다시 검색 */
export async function searchAddresses(query: string): Promise<AddressItem[]> {
  const json = await get("search/address.json", { query, size: "10" });
  let items = (json.documents || []).map(toItem).filter(Boolean) as AddressItem[];
  if (!items.length) {
    const places = await get("search/keyword.json", { query, size: "5" });
    const names = [...new Set<string>((places.documents || []).map((d: any) => d.address_name).filter(Boolean))];
    const found = await Promise.all(
      names.map((name) =>
        get("search/address.json", { query: name, size: "1" })
          .then((r) => toItem(r.documents?.[0]))
          .catch(() => null)
      )
    );
    items = found.filter(Boolean) as AddressItem[];
  }
  const seen = new Set<string>();
  return items.filter((i) => !seen.has(i.id) && seen.add(i.id));
}

/** 반경 내 가장 가까운 버스정류장 (직선거리, m) */
export async function nearestBusStop(x: string, y: string) {
  const json = await get("search/keyword.json", { query: "버스정류장", x, y, radius: "1000", sort: "distance", size: "15" });
  const doc = (json.documents || []).find((d: any) => /버스정류장|정류장|정류소/.test(`${d.category_name} ${d.place_name}`));
  return doc ? { name: doc.place_name as string, distance: Number(doc.distance) } : null;
}
