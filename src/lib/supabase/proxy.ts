import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

/** 로그인 없이 접근 가능한 경로 */
const PUBLIC_PATHS = ["/login", "/signup", "/auth"];

/** 매 요청마다 세션을 갱신하고, 비로그인 사용자를 /login으로 보낸다. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // createServerClient와 getClaims() 사이에 다른 코드를 넣지 말 것 (세션이 무작위로 끊길 수 있음)
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims);

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // API는 리다이렉트하지 않고 각 라우트가 401을 돌려준다
  const isApi = pathname.startsWith("/api/");
  if (!isLoggedIn && !isPublic && !isApi) return redirectTo("/login", request, response);
  if (isLoggedIn && (pathname === "/login" || pathname === "/signup")) {
    return redirectTo("/", request, response);
  }

  return response;
}

/** 리다이렉트하면서 갱신된 세션 쿠키·헤더를 그대로 옮긴다. */
function redirectTo(pathname: string, request: NextRequest, from: NextResponse) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  from.headers.forEach((value, key) => {
    if (key.toLowerCase() === "cache-control") redirect.headers.set(key, value);
  });
  return redirect;
}
