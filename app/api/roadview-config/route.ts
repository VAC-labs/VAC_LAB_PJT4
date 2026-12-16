import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** 카카오 지도 JavaScript 키 (브라우저용 공개 키) */
export async function GET() {
  return NextResponse.json({ appKey: process.env.NEXT_PUBLIC_KAKAO_JS_KEY || "" });
}
