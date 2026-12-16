import { NextResponse } from "next/server";
import { ApiError, askJson, hasKey } from "@/lib/server/claude";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface Candidate {
  index: number;
  purpose: string;
  frame: string;
  roof: string;
  grade: number;
  cost: number;
}

interface Body {
  images?: string[];
  purpose?: string;
  building?: Record<string, string | number>;
  candidates?: Candidate[];
}

type Grade = "상급" | "중급" | "하급" | "판독불가";
interface Result {
  recommendation: { index: number; reason: string };
  materials: {
    category: "외장재" | "지붕재" | "창호";
    name: string;
    grade: Grade;
    reason: string;
    comparison: { high: string; middle: string; low: string };
  }[];
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["recommendation", "materials"],
  properties: {
    recommendation: {
      type: "object",
      additionalProperties: false,
      required: ["index", "reason"],
      properties: {
        index: { type: "integer", description: "후보 목록의 index. 고를 수 없으면 -1" },
        reason: { type: "string" },
      },
    },
    materials: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["category", "name", "grade", "reason", "comparison"],
        properties: {
          category: { type: "string", enum: ["외장재", "지붕재", "창호"] },
          name: { type: "string" },
          grade: { type: "string", enum: ["상급", "중급", "하급", "판독불가"] },
          reason: { type: "string" },
          comparison: {
            type: "object",
            additionalProperties: false,
            required: ["high", "middle", "low"],
            properties: { high: { type: "string" }, middle: { type: "string" }, low: { type: "string" } },
          },
        },
      },
    },
  },
};

const SYSTEM = `당신은 감정평가법인의 건물 재조달원가 산정을 돕는 건축 마감재 판독 보조자입니다.
건물 사진(로드뷰 캡처 또는 현장 사진)과 건축물대장 정보를 보고 두 가지를 판단합니다.

1. 주요 마감재 판독 (외장재·지붕재·창호, 각 1개씩 정확히 3개)
 - name: 사진에서 보이는 재료명 (예: 화강석 버너구이, 드라이비트, 치장벽돌, 알루미늄 복합패널, 컬러강판, 아스팔트 슁글, 시스템창호 복층유리 등). 추정이면 그렇게 판단한 근거를 reason에.
 - grade: 같은 용도 건물에서 통상적인 사양과 비교한 등급 (상급/중급/하급). 사진에서 해당 부위가 보이지 않거나 확인이 어려우면 "판독불가", name은 "판독불가".
 - reason: 한두 문장. 사진에서 확인한 근거(질감·줄눈·색상·두께감·프레임 등)와 등급 판단 이유.
 - comparison: 같은 부위의 상급(high)·중급(middle)·하급(low) 대표 재료 예시를 짧게(15자 안팎). 판독한 등급 칸에도 예시를 넣습니다.
 - 사진에 없는 내용을 지어내지 않습니다. 인접 건물과 혼동하지 말고, 사진 중앙의 대상 건물만 봅니다.

2. 신축단가 후보 중 추천 (recommendation)
 - 후보는 "건물 신축단가표"의 행이며, 구조(frame)·지붕(roof)·급수(grade, 숫자가 작을수록 고급)·단가(cost, 원/㎡)를 가집니다.
 - 건축물대장의 구조·지붕과 가장 맞는 구조·지붕 후보 중에서, 판독한 마감재 수준과 외관 상태에 맞는 급수를 고릅니다.
 - 사용승인일과 분석일 기준 경과연수, 외관 관리 상태는 급수 판단의 참고로만 씁니다(재조달원가는 신축 기준).
 - index는 반드시 후보 목록에 있는 값. 판단 근거가 전혀 없으면 -1.
 - reason: 2~3문장, 한국어 "~함/~임" 체. 구조·지붕 일치 여부와 급수 선택 근거(판독한 마감재)를 구체적으로.

모든 문장은 한국어로, 간결하게 씁니다.`;

const DATA_URL = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/;

export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const images = (body.images || [])
    .slice(0, 6)
    .map((url) => url.match(DATA_URL))
    .filter((m): m is RegExpMatchArray => !!m);
  const candidates = (body.candidates || []).filter((c) => Number.isInteger(c.index));
  if (!images.length) return NextResponse.json({ error: "분석할 사진이 없습니다." }, { status: 400 });
  if (!hasKey())
    return NextResponse.json(
      { error: "사진 판독을 위한 Claude API 키가 설정되지 않았습니다. Vercel 환경변수 ANTHROPIC_API_KEY를 등록해 주세요." },
      { status: 503 }
    );

  const b = body.building || {};
  const info = [
    `선택 용도: ${body.purpose || "-"}`,
    `건축물대장 구조: ${b.structure || "-"}`,
    `건축물대장 지붕: ${b.roof || "-"}`,
    `주용도: ${b.usage || "-"}`,
    `층수: ${b.floors || "-"}`,
    `높이: ${b.height || "-"}`,
    `사용승인일: ${b.approval || "-"}`,
    `분석일: ${b.analysisDate || new Date().toISOString().slice(0, 10)}`,
  ].join("\n");
  const list = candidates
    .map((c) => `${c.index}\t${c.frame}\t${c.roof}\t${c.grade}급\t${Number(c.cost).toLocaleString("ko-KR")}원/㎡`)
    .join("\n");

  const content = [
    ...images.map((m) => ({ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } })),
    {
      type: "text",
      text: `[건물 정보]\n${info}\n\n[신축단가 후보] (index · 구조 · 지붕 · 급수 · 단가)\n${list || "(후보 없음)"}\n\n사진 ${images.length}장은 같은 건물입니다${
        images.length > 1 ? "(로드뷰는 첫 장이 전체, 나머지는 확대 부분)" : ""
      }. 위 기준으로 판독해 주세요.`,
    },
  ];

  try {
    const result = await askJson<Result>({ system: SYSTEM, content, schema: SCHEMA });
    const valid = new Set(candidates.map((c) => c.index));
    const rec = result.recommendation;
    const materials = (Array.isArray(result.materials) ? result.materials : []).map((m) => ({
      ...m,
      name: m.grade === "판독불가" ? "판독불가" : m.name,
      comparison: m.comparison || { high: "", middle: "", low: "" },
    }));
    return NextResponse.json({
      recommendation: rec && valid.has(rec.index) ? { index: rec.index, reason: rec.reason } : null,
      materials,
    });
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 500;
    return NextResponse.json({ error: (e as Error).message || "사진 분석에 실패했습니다." }, { status });
  }
}
