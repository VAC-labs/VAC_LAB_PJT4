/** 좁은 범위(수 km)용 평면 근사: 경위도 → 기준점 기준 미터 좌표 */
export type LonLat = [number, number];
export type XY = [number, number];
export type Ring = LonLat[];

const R = 6371008.8;
const RAD = Math.PI / 180;

export function projector(origin: LonLat) {
  const kx = R * RAD * Math.cos(origin[1] * RAD);
  const ky = R * RAD;
  return (p: LonLat): XY => [(p[0] - origin[0]) * kx, (p[1] - origin[1]) * ky];
}

export function distanceMeters(a: LonLat, b: LonLat) {
  const lat1 = a[1] * RAD, lat2 = b[1] * RAD, dlat = lat2 - lat1, dlon = (b[0] - a[0]) * RAD;
  const h = Math.sin(dlat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dlon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function area(ring: XY[]) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

export function perimeter(ring: XY[]) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) s += Math.hypot(ring[(i + 1) % ring.length][0] - ring[i][0], ring[(i + 1) % ring.length][1] - ring[i][1]);
  return s;
}

export function centroid(ring: XY[]): XY {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const f = x1 * y2 - x2 * y1;
    a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  if (Math.abs(a) < 1e-9) {
    const n = ring.length || 1;
    return [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

export function centroidLonLat(ring: Ring): LonLat {
  const to = projector(ring[0]);
  const c = centroid(ring.map(to));
  const kx = R * RAD * Math.cos(ring[0][1] * RAD), ky = R * RAD;
  return [ring[0][0] + c[0] / kx, ring[0][1] + c[1] / ky];
}

function pointSegment(p: XY, a: XY, b: XY) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** 점 → 다각형 경계까지 거리 */
export function pointRingDistance(p: XY, ring: XY[]) {
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) d = Math.min(d, pointSegment(p, ring[i], ring[(i + 1) % ring.length]));
  return d;
}

export function insideRing(p: XY, ring: XY[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** 방위 8방 (북 기준 시계방향) */
export function direction8(dx: number, dy: number) {
  const deg = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
  return ["북", "북동", "동", "남동", "남", "남서", "서", "북서"][Math.round(deg / 45) % 8];
}

/** 광선 p + t·n 과 다각형 경계의 가장 가까운 교점 t (t>0) */
function rayExit(p: XY, n: XY, ring: XY[]) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const den = n[0] * ey - n[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den;
    const u = ((a[0] - p[0]) * n[1] - (a[1] - p[1]) * n[0]) / den;
    if (t > 1e-6 && u >= 0 && u <= 1) best = Math.min(best, t);
  }
  return best;
}

export interface Contact {
  /** 접한 변 길이 합 (m) */
  length: number;
  /** 본건 중심 → 접한 변 중점 방위 */
  direction: string;
  /** 접한 지점에서 도로를 가로지른 폭 추정 (m) */
  width: number | null;
}

/**
 * 본건 다각형(subject)과 도로 다각형(road)이 맞닿은 부분 분석
 * - 본건 변 중 도로 경계에서 tol(m) 이내인 변 = 접한 변
 * - 폭: 접한 변 중점에서 바깥쪽 법선으로 도로를 가로지른 길이 (실패 시 2·면적/둘레)
 */
export function contact(subject: XY[], road: XY[], tol = 1.5): Contact | null {
  const c = centroid(subject);
  let length = 0, mx = 0, my = 0;
  const widths: { w: number; len: number }[] = [];
  for (let i = 0; i < subject.length; i++) {
    const a = subject[i], b = subject[(i + 1) % subject.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.3) continue;
    const mid: XY = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // 변의 양 끝과 중점이 모두 도로 경계 가까이 있어야 접한 변
    const near = [a, mid, b].filter((p) => pointRingDistance(p, road) <= tol || insideRing(p, road)).length;
    if (near < 2) continue;
    length += len; mx += mid[0] * len; my += mid[1] * len;
    // 바깥쪽 법선
    let n: XY = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
    if ((mid[0] - c[0]) * n[0] + (mid[1] - c[1]) * n[1] < 0) n = [-n[0], -n[1]];
    const start: XY = [mid[0] + n[0] * 0.3, mid[1] + n[1] * 0.3];
    if (insideRing(start, road)) {
      const t = rayExit(start, n, road);
      if (Number.isFinite(t) && t < 100) widths.push({ w: t + 0.3, len });
    }
  }
  if (length < 1) return null;
  const mid: XY = [mx / length, my / length];
  let width: number | null = null;
  if (widths.length) {
    // 접한 길이로 가중한 중앙값에 가까운 값
    widths.sort((x, y) => x.w - y.w);
    const total = widths.reduce((s, x) => s + x.len, 0);
    let acc = 0;
    for (const x of widths) { acc += x.len; if (acc >= total / 2) { width = x.w; break; } }
  } else {
    const p = perimeter(road);
    width = p > 0 ? (2 * area(road)) / p : null;
  }
  return { length, direction: direction8(mid[0] - c[0], mid[1] - c[1]), width };
}
