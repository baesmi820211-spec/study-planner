import { parseCsv, type CsvRow } from "@/lib/csv";

const MAX_BYTES = 2 * 1024 * 1024; // 2MB
const TIMEOUT_MS = 10_000;

/**
 * 구글시트 링크를 CSV 다운로드 주소로 바꾼다. docs.google.com/spreadsheets 링크만 허용
 * (서버가 임의의 주소로 요청을 보내지 않도록).
 * - 웹에 게시 링크: .../d/e/{id}/pub?output=csv  → 그대로 (output=csv 보장)
 * - 일반 공유 링크: .../d/{id}/edit#gid=123      → .../d/{id}/export?format=csv&gid=123
 */
export function toCsvUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("올바른 URL이 아닙니다.");
  }
  if (url.protocol !== "https:" || url.hostname !== "docs.google.com" || !url.pathname.startsWith("/spreadsheets/")) {
    throw new Error("구글시트 링크(https://docs.google.com/spreadsheets/...)만 사용할 수 있습니다.");
  }

  // 웹에 게시한 링크
  if (url.pathname.startsWith("/spreadsheets/d/e/")) {
    if (url.pathname.endsWith("/pubhtml")) url.pathname = url.pathname.replace(/\/pubhtml$/, "/pub");
    url.searchParams.set("output", "csv");
    url.hash = "";
    return url.toString();
  }

  // 일반 공유 링크
  const m = url.pathname.match(/^\/spreadsheets\/d\/([\w-]+)/);
  if (!m) throw new Error("구글시트 문서 ID를 찾을 수 없습니다.");
  const gid = url.searchParams.get("gid") ?? url.hash.match(/gid=(\d+)/)?.[1];
  const out = new URL(`https://docs.google.com/spreadsheets/d/${m[1]}/export`);
  out.searchParams.set("format", "csv");
  if (gid) out.searchParams.set("gid", gid);
  return out.toString();
}

/** CSV를 내려받아 행 목록으로 파싱한다. 실패하면 사용자에게 보여줄 메시지로 throw. */
export async function fetchSheetCsv(csvUrl: string): Promise<CsvRow[]> {
  let res: Response;
  try {
    res = await fetch(csvUrl, { cache: "no-store", redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    const timeout = e instanceof Error && e.name === "TimeoutError";
    throw new Error(timeout ? "시트 응답이 너무 늦습니다. 잠시 후 다시 시도하세요." : "시트에 연결할 수 없습니다.");
  }

  if (!res.ok) {
    throw new Error(
      res.status === 401 || res.status === 403 || res.status === 404
        ? `시트를 열 수 없습니다 (${res.status}). '웹에 게시'를 했거나 '링크가 있는 모든 사용자'에게 공유되어 있는지 확인하세요.`
        : `시트를 가져오지 못했습니다 (${res.status}).`,
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("text/html")) {
    throw new Error("CSV가 아닌 웹페이지가 반환되었습니다. 시트가 공개되어 있는지 확인하세요 (로그인 페이지로 이동했을 수 있음).");
  }

  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) throw new Error("시트가 너무 큽니다 (2MB 초과).");
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error("시트가 너무 큽니다 (2MB 초과).");

  return parseCsv(text);
}
