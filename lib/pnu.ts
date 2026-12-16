/** PNU(19자리) = 법정동코드 10 + 대지구분 1(1 일반, 2 산) + 본번 4 + 부번 4 */
export function makePnu(bcode: string, mountain: boolean, bun: string | number, ji: string | number) {
  return `${bcode}${mountain ? "2" : "1"}${String(bun || 0).padStart(4, "0")}${String(ji || 0).padStart(4, "0")}`;
}

export function parsePnu(pnu: string) {
  if (!/^\d{19}$/.test(pnu)) throw new Error("필지 고유번호(PNU)가 올바르지 않습니다.");
  return {
    bcode: pnu.slice(0, 10),
    mountain: pnu[10] === "2",
    bun: pnu.slice(11, 15),
    ji: pnu.slice(15, 19),
  };
}
