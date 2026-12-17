import { NextResponse } from "next/server";
import {
  landCharacteristics,
  landUses,
  parcelByPnu,
  parcelsInBox,
  standardLandAttrs,
  standardLandsInBox,
  type Parcel,
} from "@/lib/server/vworld";
import { nearestBusStop, busDebug } from "@/lib/server/bus";
import { standardLandEnvironment } from "@/lib/server/stdland";
import { parsePnu } from "@/lib/pnu";
import { centroidLonLat, contact, distanceMeters, projector, type LonLat } from "@/lib/geo";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function settle<T>(p: Promise<T>, label: string, errors: string[]): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    errors.push(`${label}: ${(e as Error).message}`);
    return null;
  }
}

const norm = (v: unknown) => String(v ?? "").replace(/\s+/g, "");
const flat = (k: string) => k.toLowerCase().replace(/_/g, "");

/** 응답 항목 이름을 미리 확정할 수 없어 뜻으로 찾기 (이름 있는 값 우선) */
function pick(props: Record<string, unknown>, patterns: RegExp[]) {
  const keys = Object.keys(props);
  for (const re of patterns) {
    const named = keys.filter((k) => re.test(flat(k)));
    const best = named.find((k) => /nm$|name$/.test(flat(k)) && String(props[k] ?? "").trim()) || named.find((k) => String(props[k] ?? "").trim());
    if (best) return { key: best, value: String(props[best]).trim() };
  }
  return null;
}
const ZONE = [/^prposareanm1$/, /^prposarea1nm$/, /prposareanm/, /용도지역/];
const USE = [/^ladusesittnnm$/, /ladusesittn/, /landuse/, /이용상황/];
const ENV = [/envrn/, /srnd/, /envir/, /arnd/, /주위환경/];
const YEAR = [/^stdryear$/, /year/];

/* ── 주위환경: 용도지역·이용상황이 같은 가장 가까운 표준지 ── */
let debugSample: Record<string, unknown> | null = null;
async function nearestStandardLand(pnu: string, origin: LonLat, zone: string, use: string, errors: string[]) {
  for (const deg of [0.012, 0.035]) {
    const lands = await standardLandsInBox(origin[0] - deg * 1.25, origin[1] - deg, origin[0] + deg * 1.25, origin[1] + deg);
    if (!lands.length) continue;
    // WFS 속성에 없는 항목은 법정동별 속성조회로 보충
    const needAttr = !lands.some((l) => pick(l.props, ENV)) || !lands.some((l) => pick(l.props, USE));
    if (needAttr) {
      const codes = [...new Set(lands.map((l) => l.pnu.slice(0, 10)).filter((c) => c.length === 10))].slice(0, 12);
      const rows = (await Promise.all(codes.map((c) => standardLandAttrs(c).catch(() => [])))).flat();
      const byPnu = new Map<string, Record<string, unknown>>();
      for (const r of rows) {
        const prev = byPnu.get(String(r.pnu));
        if (!prev || Number(r.stdrYear || 0) >= Number(prev.stdrYear || 0)) byPnu.set(String(r.pnu), r);
      }
      for (const l of lands) Object.assign(l.props, byPnu.get(l.pnu) || {});
    }
    debugSample = lands[0].props;
    const matches = lands
      .filter((l) => l.point)
      .map((l) => ({
        l,
        zone: pick(l.props, ZONE)?.value || "",
        use: pick(l.props, USE)?.value || "",
        dist: distanceMeters(origin, l.point as LonLat),
      }))
      .filter((m) => norm(m.zone) === norm(zone))
      .sort((a, b) => a.dist - b.dist);
    // 이용상황이 같은 표준지 우선, 없으면 같은 계열(상업·주거·공업 등)
    const group = (u: string) => norm(u).replace(/(용|기타|나지)$/g, "").slice(0, 2);
    const exact = matches.filter((m) => norm(m.use) === norm(use));
    const similar = exact.length ? [] : matches.filter((m) => group(m.use) && group(m.use) === group(use));
    const picked = exact.length ? exact : similar;
    // 가까운 순으로 주위환경이 있는 표준지 (최대 3곳 확인)
    for (const m of picked.slice(0, 3)) {
      const env = await standardLandEnvironment(m.l.pnu);
      if (!env?.environment) continue;
      return {
        text: env.environment,
        pnu: m.l.pnu,
        year: env.year || pick(m.l.props, YEAR)?.value || "",
        zone: m.zone,
        usage: m.use,
        distance: Math.round(m.dist),
        similar: !exact.length,
        address: [String(m.l.props.ldCodeNm || ""), String(m.l.props.mnnmSlno || "")].filter(Boolean).join(" "),
      };
    }
    if (picked.length) {
      errors.push(`주위환경: 가까운 표준지 ${picked.slice(0, 3).map((m) => m.l.pnu).join(", ")}의 주위환경 값이 없습니다.`);
      return null;
    }
  }
  errors.push(`주위환경: 반경 약 4km 안에 용도지역(${zone || "-"})·이용상황(${use || "-"})이 같은 표준지가 없습니다.`);
  return null;
}

/* ── 도로상태: 본건과 맞닿은 지목 '도' 필지 ── */
const isRoad = (p: Parcel) => /도$/.test(p.jibun.trim());

async function roadContacts(subject: Parcel) {
  const ring = subject.rings[0];
  if (!ring?.length) return [];
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  const pad = 0.0002; // 약 20m
  const around = await parcelsInBox(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad);
  const to = projector(ring[0]);
  const subj = ring.map(to);
  const found: { direction: string; width: number | null; length: number }[] = [];
  for (const p of around) {
    if (p.pnu === subject.pnu || !isRoad(p)) continue;
    for (const r of p.rings) {
      const c = contact(subj, r.map(to));
      if (c) found.push(c);
    }
  }
  // 같은 방향은 접한 길이가 긴 것 하나
  const bySide = new Map<string, (typeof found)[number]>();
  for (const c of found) {
    const prev = bySide.get(c.direction);
    if (!prev || c.length > prev.length) bySide.set(c.direction, c);
  }
  return [...bySide.values()]
    .filter((c) => c.width === null || c.width >= 2)
    .sort((a, b) => (b.width || 0) - (a.width || 0) || b.length - a.length);
}

function widthText(w: number | null) {
  if (!w || !Number.isFinite(w)) return "";
  return `노폭 약 ${Math.max(1, Math.round(w))}미터`;
}

function roadText(contacts: Awaited<ReturnType<typeof roadContacts>>, roadSide: string) {
  if (contacts.length === 1) {
    const c = contacts[0];
    return `본건의 ${c.direction}측으로 ${widthText(c.width) ? widthText(c.width) + "의 " : ""}포장도로와 접함.`;
  }
  if (contacts.length >= 2) {
    const [a, b] = contacts;
    return `본건의 ${a.direction}측으로 ${widthText(a.width) || "노폭 미상"}, ${b.direction}측으로 ${widthText(b.width) || "노폭 미상"}의 포장도로와 각각 접함.`;
  }
  if (/맹지/.test(roadSide)) return "본건은 지적도상 도로와 접하지 않은 맹지임.";
  return null;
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
  debugSample = null;
  const [chr, uses, subject, bus] = await Promise.all([
    settle(landCharacteristics(pnu), "토지특성", errors),
    settle(landUses(pnu), "토지이용계획", errors),
    settle(parcelByPnu(pnu), "지적도", errors),
    lat && lon ? settle(nearestBusStop(Number(lon), Number(lat), pnu.startsWith("11")), "버스정류장", errors) : Promise.resolve(undefined),
  ]);

  const origin: LonLat | null =
    lat && lon ? [Number(lon), Number(lat)] : subject?.rings[0]?.length ? centroidLonLat(subject.rings[0]) : null;
  const zone = String(chr?.prposArea1Nm || "");
  const use = String(chr?.ladUseSittnNm || "");
  const roadSide = String(chr?.roadSideCodeNm || "");

  const [environment, contacts] = await Promise.all([
    chr && origin ? settle(nearestStandardLand(pnu, origin, zone, use, errors), "주위환경", errors) : Promise.resolve(null),
    subject ? settle(roadContacts(subject), "도로상태", errors) : Promise.resolve(null),
  ]);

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
    environment,
    planning,
    road: { text: contacts ? roadText(/한면/.test(roadSide) ? contacts.slice(0, 1) : contacts.slice(0, 2), roadSide) : null, contacts: contacts || [], roadSide },
    ...(sp.get("debug") ? { debugSample, debugBus: busDebug.last } : {}),
    bus: bus ?? null,
    busChecked: bus !== undefined && !errors.some((e) => e.startsWith("버스정류장")),
    errors,
  });
}
