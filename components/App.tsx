"use client";

import { memo, useEffect, useState } from "react";
import Logo from "./Logo";
import MenuDrawer from "./MenuDrawer";
import Assistant from "./Assistant";
import { HEADER_NOTE } from "@/lib/menu";
import { MAIN_HTML } from "./markup";

/** 원본 화면 스크립트 (로드 순서 유지) */
const SCRIPTS = [
  "html2canvas.min.js",
  "jspdf.umd.min.js",
  "cost-data.js",
  "tax.js",
  "analysis-ui.js",
  "app.js",
  "building-lookup.js",
  "roadview.js",
  "building-summary.js",
  "land-summary.js",
];

/** 본문은 원본 스크립트가 직접 다루므로 React가 다시 그리지 않게 고정 */
const Main = memo(function Main() {
  return <div className="vaas-root" dangerouslySetInnerHTML={{ __html: MAIN_HTML }} />;
});

declare global {
  interface Window {
    __vaasLoaded?: boolean;
    materialAnalysisEndpoint?: string;
  }
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (window.__vaasLoaded) return;
    window.__vaasLoaded = true;
    window.materialAnalysisEndpoint = "/api/materials";
    for (const name of SCRIPTS) {
      const s = document.createElement("script");
      s.src = `/vaas/${name}?v=1`;
      s.async = false; // 순서대로 실행
      document.body.append(s);
    }
  }, []);

  return (
    <div className="app">
      <MenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
      <header className="topbar">
        <button className="logo-btn" onClick={() => setMenuOpen(true)} aria-label="사이트 메뉴 열기">
          <Logo />
        </button>
        <div className="divider" />
        <h1>건물 재조달원가 분석</h1>
        <div className="company">{HEADER_NOTE}</div>
      </header>
      <Main />
      <Assistant />
    </div>
  );
}
