"use client";

import { useEffect, useRef, useState } from "react";

const PLACEHOLDER = "수정할 사항이 있으시면 말씀해주세요.";

/** 우측 하단 김비서: 클릭하면 왼쪽에 대화창 → 전송 시 네이버웍스 집행부 메시지방으로 */
export default function Assistant() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const trapRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function send() {
    const value = text.trim();
    if (!value || state === "sending") return;
    setState("sending");
    setError("");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: value, page: location.href, website: trapRef.current?.value || "" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "전송하지 못했습니다.");
      setState("sent");
      setText("");
      setTimeout(() => {
        setOpen(false);
        setState("idle");
      }, 1400);
    } catch (e) {
      setState("error");
      setError((e as Error).message);
    }
  }

  return (
    <div className="assistant">
      {open && (
        <div className="assistant-bubble" role="dialog" aria-label="수정 요청 보내기">
          {state === "sent" ? (
            <p className="assistant-done">전송했습니다. 감사합니다.</p>
          ) : (
            <>
              <textarea
                ref={boxRef}
                value={text}
                maxLength={1000}
                placeholder={focused ? "" : PLACEHOLDER}
                aria-label="수정 요청 내용"
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onChange={(e) => {
                  setText(e.target.value);
                  if (state === "error") setState("idle");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
                }}
              />
              <input ref={trapRef} className="assistant-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <button
                type="button"
                className="assistant-send"
                onClick={send}
                disabled={!text.trim() || state === "sending"}
                aria-label="보내기"
                title="보내기 (Ctrl+Enter)"
              >
                {state === "sending" ? (
                  <span className="assistant-spin" />
                ) : (
                  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                    <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10.1 15 12 3.4 13.9z" fill="currentColor" />
                  </svg>
                )}
              </button>
              {state === "error" && <p className="assistant-error" role="alert">{error}</p>}
            </>
          )}
        </div>
      )}
      <button
        type="button"
        className="assistant-avatar"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "수정 요청 창 닫기" : "수정 요청 보내기"}
        aria-expanded={open}
        title="김비서에게 수정 요청"
      >
        <img src="/assistant.png" alt="" />
      </button>
    </div>
  );
}
