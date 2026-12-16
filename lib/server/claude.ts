const BASE = "https://api.anthropic.com/v1";

export const hasKey = () => !!process.env.ANTHROPIC_API_KEY;

export class ApiError extends Error {
  constructor(message: string, public status = 500) {
    super(message);
  }
}

interface MessageResponse {
  stop_reason?: string;
  content?: { type: string; text?: string }[];
}

async function messages(body: unknown, version: string): Promise<MessageResponse> {
  const res = await fetch(`${BASE}/messages`, {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY || "",
      "anthropic-version": version,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* 텍스트 응답 */
  }
  if (!res.ok) {
    const msg = json?.error?.message || text.slice(0, 300);
    console.error("Anthropic", res.status, msg);
    if (res.status === 401) throw new ApiError("Claude API 키가 올바르지 않습니다. 환경변수 ANTHROPIC_API_KEY를 확인하세요.", 500);
    if (res.status === 429) throw new ApiError("Claude API 사용 한도를 초과했습니다. 잠시 후 다시 시도하세요.", 429);
    if (res.status === 529) throw new ApiError("Claude API가 일시적으로 혼잡합니다. 잠시 후 다시 시도하세요.", 503);
    throw new ApiError(`Claude API 요청 실패: ${msg}`, 502);
  }
  return json as MessageResponse;
}

function extractJson(text: string) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  return JSON.parse(body.slice(body.indexOf("{"), body.lastIndexOf("}") + 1));
}

/**
 * 구조화 출력(JSON Schema)으로 JSON 하나를 받음.
 * 모델이 구조화 출력을 거절하면 프롬프트로 JSON을 요청해 한 번 더 시도.
 */
export async function askJson<T>(opts: {
  system: string;
  content: unknown[];
  schema: Record<string, unknown>;
  maxTokens?: number;
}): Promise<T> {
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
  const request = (structured: boolean) =>
    messages({
      model,
      max_tokens: opts.maxTokens ?? 4000,
      system: structured
        ? opts.system
        : `${opts.system}\n\n[출력]\n아래 JSON Schema에 맞는 JSON 객체 하나만 출력합니다. 설명 문장이나 코드블록 없이 JSON만.\n${JSON.stringify(opts.schema)}`,
      messages: [{ role: "user", content: opts.content }],
      ...(structured ? { output_config: { format: { type: "json_schema", schema: opts.schema } } } : {}),
    }, structured ? "2026-10-21" : "2023-06-01");

  let res: MessageResponse;
  let structured = true;
  try {
    res = await request(true);
  } catch (e) {
    // 구조화 출력을 지원하지 않는 모델·버전이면 일반 응답으로 한 번 더
    if (!(e instanceof ApiError) || e.status !== 502) throw e;
    structured = false;
    res = await request(false);
  }
  if (res.stop_reason === "refusal") throw new ApiError("모델이 사진 분석을 거절했습니다. 다른 사진으로 시도해 주세요.", 502);
  if (res.stop_reason === "max_tokens") throw new ApiError("분석 결과가 잘렸습니다. 다시 시도해 주세요.", 502);
  const text = (res.content || []).filter((c) => c.type === "text").map((c) => c.text || "").join("");
  if (!text) throw new ApiError("분석 결과가 비어 있습니다. 다시 시도해 주세요.", 502);
  try {
    return (structured ? JSON.parse(text) : extractJson(text)) as T;
  } catch {
    throw new ApiError("분석 결과를 해석하지 못했습니다. 다시 시도해 주세요.", 502);
  }
}
