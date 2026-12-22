import { createSign } from "node:crypto";

/**
 * 네이버웍스 API 2.0 — 서비스 계정(JWT)으로 토큰을 받아 봇이 메시지방에 글을 올림
 * 봇 이름(예: 김비서)은 Developer Console에서 봇을 만들 때 정한 이름으로 표시됨
 */
const env = (k: string) => (process.env[k] || "").trim().replace(/^["']|["']$/g, "");

export function naverWorksConfig() {
  const cfg = {
    clientId: env("NAVER_WORKS_CLIENT_ID"),
    clientSecret: env("NAVER_WORKS_CLIENT_SECRET"),
    serviceAccount: env("NAVER_WORKS_SERVICE_ACCOUNT"),
    privateKey: env("NAVER_WORKS_PRIVATE_KEY").replace(/\\n/g, "\n"),
    botId: env("NAVER_WORKS_BOT_ID"),
    channelId: env("NAVER_WORKS_CHANNEL_ID"),
  };
  const names: Record<keyof typeof cfg, string> = {
    clientId: "NAVER_WORKS_CLIENT_ID",
    clientSecret: "NAVER_WORKS_CLIENT_SECRET",
    serviceAccount: "NAVER_WORKS_SERVICE_ACCOUNT",
    privateKey: "NAVER_WORKS_PRIVATE_KEY",
    botId: "NAVER_WORKS_BOT_ID",
    channelId: "NAVER_WORKS_CHANNEL_ID",
  };
  const missing = (Object.keys(cfg) as (keyof typeof cfg)[]).filter((k) => !cfg[k]).map((k) => names[k]);
  return { cfg, missing };
}

const b64url = (v: Buffer | string) => Buffer.from(v).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

let cached: { token: string; expires: number } | null = null;

async function accessToken(cfg: ReturnType<typeof naverWorksConfig>["cfg"]) {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({ iss: cfg.clientId, sub: cfg.serviceAccount, iat: now, exp: now + 3600 }));
  let signature: string;
  try {
    signature = b64url(createSign("RSA-SHA256").update(`${head}.${body}`).sign(cfg.privateKey));
  } catch {
    throw new Error("NAVER_WORKS_PRIVATE_KEY 형식을 확인해 주세요. (-----BEGIN PRIVATE KEY----- 로 시작하는 전체 내용)");
  }
  const res = await fetch("https://auth.worksmobile.com/oauth2/v2.0/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      assertion: `${head}.${body}.${signature}`,
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      scope: "bot",
    }),
    cache: "no-store",
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) {
    throw new Error(`네이버웍스 인증 실패 (${res.status}${json.error_description || json.error ? `: ${json.error_description || json.error}` : ""})`);
  }
  cached = { token: json.access_token, expires: Date.now() + Number(json.expires_in || 3600) * 1000 };
  return cached.token;
}

/** 봇이 메시지방(channelId)에 텍스트 메시지 전송 */
export async function postToChannel(text: string) {
  const { cfg, missing } = naverWorksConfig();
  if (missing.length) throw new Error(`아직 네이버웍스 연결 설정이 없습니다 (Vercel 환경변수 ${missing.length}개 필요).`);

  const send = async (token: string) =>
    fetch(`https://www.worksapis.com/v1.0/bots/${encodeURIComponent(cfg.botId)}/channels/${encodeURIComponent(cfg.channelId)}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ content: { type: "text", text } }),
      cache: "no-store",
    });
  let res = await send(await accessToken(cfg));
  if (res.status === 401) {
    cached = null; // 토큰 만료 등 → 한 번 새로 받아 재시도
    res = await send(await accessToken(cfg));
  }
  if (!res.ok) {
    const t = await res.text();
    let msg = t.slice(0, 200);
    try {
      const j = JSON.parse(t);
      msg = j.description || j.message || j.code || msg;
    } catch {
      /* 텍스트 응답 */
    }
    if (res.status === 403 || res.status === 404) msg += " — 봇이 메시지방에 초대되어 있는지, 봇 ID·채널 ID를 확인해 주세요.";
    throw new Error(`네이버웍스 전송 실패 (${res.status}): ${msg}`);
  }
}
