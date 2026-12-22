import nodemailer from "nodemailer";

/**
 * 회사메일(네이버웍스 메일) SMTP로 발송
 * - SMTP_USER: 보내는 계정 (예: 회사메일 주소), SMTP_PASS: 네이버웍스 '외부 앱 비밀번호'
 * - MAIL_TO: 받는 주소 (없으면 SMTP_USER 에게)
 * - 서버 기본값: smtp.worksmobile.com:465 (SSL)
 */
const env = (k: string) => (process.env[k] || "").trim().replace(/^["']|["']$/g, "");

export function mailConfig() {
  const user = env("SMTP_USER");
  const pass = env("SMTP_PASS").replace(/\s+/g, "");
  const port = Number(env("SMTP_PORT") || 465);
  return {
    host: env("SMTP_HOST") || "smtp.worksmobile.com",
    port,
    secure: port === 465,
    user,
    pass,
    to: env("MAIL_TO") || user,
    missing: [!user && "SMTP_USER", !pass && "SMTP_PASS"].filter(Boolean) as string[],
  };
}

export async function sendMail(subject: string, text: string) {
  const cfg = mailConfig();
  if (cfg.missing.length) throw new Error(`아직 메일 발송 설정이 없습니다 (Vercel 환경변수 ${cfg.missing.join(", ")} 필요).`);
  const transport = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    requireTLS: !cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    await transport.sendMail({
      from: { name: "김비서", address: cfg.user },
      to: cfg.to,
      subject,
      text,
    });
  } catch (e) {
    const err = e as Error & { responseCode?: number; code?: string };
    if (err.responseCode === 535 || err.code === "EAUTH") {
      throw new Error("메일 계정 인증 실패 — SMTP_PASS에 네이버웍스 '외부 앱 비밀번호'를 넣었는지, 메일 IMAP/SMTP 사용이 허용됐는지 확인해 주세요.");
    }
    throw new Error(`메일 발송 실패: ${err.message}`);
  }
}
