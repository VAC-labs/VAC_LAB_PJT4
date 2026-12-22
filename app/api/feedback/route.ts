import { NextResponse } from "next/server";
import { sendMail } from "@/lib/server/mail";

export const dynamic = "force-dynamic";

const SITE = "건물 재조달원가 분석";

// 같은 접속자의 연속 전송 제한 (서버 인스턴스 단위, 최소한의 도배 방지)
const recent = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now();
  const list = (recent.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  if (list.length >= 5) return true;
  list.push(now);
  recent.set(ip, list);
  return false;
}

export async function POST(req: Request) {
  let body: { text?: string; page?: string; website?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  if (body.website) return NextResponse.json({ ok: true }); // 자동 입력 봇 차단용 숨김 칸
  const text = String(body.text || "").trim();
  if (!text) return NextResponse.json({ error: "내용을 입력해 주세요." }, { status: 400 });
  if (text.length > 1000) return NextResponse.json({ error: "1,000자 이내로 입력해 주세요." }, { status: 400 });

  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  if (tooMany(ip)) return NextResponse.json({ error: "잠시 후 다시 보내 주세요." }, { status: 429 });

  const time = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  const page = String(body.page || "").slice(0, 300);
  const subject = `[${SITE}] 수정 요청 - ${text.replace(/\s+/g, " ").slice(0, 30)}${text.length > 30 ? "…" : ""}`;
  const message = `${text}\n\n────────\n사이트: ${SITE}\n시각: ${time}${page ? `\n페이지: ${page}` : ""}\n(사이트 우측 하단 김비서로 보낸 수정 요청)`;

  try {
    await sendMail(subject, message);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("feedback", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
