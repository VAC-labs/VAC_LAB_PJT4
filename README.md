# 건물 재조달원가 분석 (VAC_LAB_PJT4)

주소·건물 정보·사진으로 용도별 신축단가, 주요 마감재, 시가표준액을 비교하는 Next.js 웹앱입니다.
ChatGPT로 만든 `VAAS_건물재조달원가분석` 화면을 그대로 옮기고, 스타일은 [가치형성요인 비교](https://vac-lab-pjt-1.vercel.app)와 맞췄습니다.
사진 판독·AI 추천은 OpenAI 대신 **Claude API**를 씁니다.

## 구성

- `components/markup.ts` — 원본 화면 본문 마크업
- `public/vaas/*.js` — 원본 화면 스크립트 (로드 순서: html2canvas → jspdf → cost-data → tax → analysis-ui → app → building-lookup → roadview → building-summary → land-summary)
- `app/vaas.css` — 원본 스타일, `app/globals.css` — 상단 바·메뉴 드로워·공통 스타일 덮어쓰기
- 상단 바·로고 메뉴는 가치형성요인 비교와 동일 (`https://vac-lab-pjt-1.vercel.app/menu.json` 공통 메뉴)

## 서버 경로

| 경로 | 내용 | 출처 |
|---|---|---|
| `/api/addresses` | 주소 검색 → 지번·PNU·좌표 | 카카오 로컬 |
| `/api/buildings` | 동별 구조·지붕·용도·층수·높이·사용승인일 | 건축HUB 건축물대장 표제부 |
| `/api/land-price` | 개별공시지가 | 브이월드 |
| `/api/land-summary` | 토지특성·토지이용계획·버스정류장 (토지요항표) | 브이월드, 카카오 로컬 |
| `/api/materials` | 사진 마감재 판독 + 신축단가 AI 추천 | Claude API (구조화 출력) |
| `/api/roadview-config` | 카카오 지도 JavaScript 키 | — |
| `/api/feedback` | 우측 하단 김비서 → 네이버웍스 집행부 메시지방에 봇으로 전송 | 네이버웍스 API 2.0 |

## 환경변수 (Vercel)

| 이름 | 설명 |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API 키 |
| `ANTHROPIC_MODEL` | 선택. 기본 `claude-sonnet-5-5` |
| `NEXT_PUBLIC_KAKAO_JS_KEY` | 카카오 JavaScript 키 (플랫폼 > Web에 이 사이트 도메인 등록) |
| `KAKAO_REST_KEY` | 카카오 REST API 키 |
| `VWORLD_KEY` / `VWORLD_DOMAIN` | 브이월드 인증키 / 발급 시 등록한 도메인 |
| `DATA_GO_KR_KEY` | 공공데이터포털 인증키(Decoding) — 건축물대장 |
| `NAVER_WORKS_CLIENT_ID` / `NAVER_WORKS_CLIENT_SECRET` | 네이버웍스 Developer Console 앱 — 우측 하단 김비서 수정 요청 |
| `NAVER_WORKS_SERVICE_ACCOUNT` / `NAVER_WORKS_PRIVATE_KEY` | 같은 앱의 서비스 계정·Private Key(파일 내용 전체) |
| `NAVER_WORKS_BOT_ID` / `NAVER_WORKS_CHANNEL_ID` | 김비서 봇 ID / 집행부 메시지방 채널 ID |

원본의 `OPENAI_API_KEY`, `OPENAI_MATERIAL_MODEL`, `JUSO_API_KEY`는 쓰지 않습니다 (주소 검색은 카카오로 대체).

## 로컬 실행

```bash
npm install
cp .env.example .env.local   # 키 입력
npm run dev
```
