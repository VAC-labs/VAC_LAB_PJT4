import type { Metadata } from "next";
import Script from "next/script";
import "./vaas.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "건물 재조달원가 분석 | 밸류맵감정평가법인",
  description: "주소·건물 정보·사진으로 용도별 신축단가, 주요 마감재, 시가표준액을 비교",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>
        {children}
        {/* 공용 김비서 (수정 요청 → 회사메일) — 가치형성요인 비교 사이트에서 불러옴 */}
        <Script src="https://vac-lab-pjt-1.vercel.app/assistant.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
