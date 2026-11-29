import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

/**
 * Server Component / Server Action / Route Handler에서 사용하는 Supabase 클라이언트.
 * 요청마다 새로 만들어야 한다.
 */
export async function createClient() {
  // Supabase가 세션 만료 확인에 Date.now()를 쓰므로, 미리 렌더링하지 말고 요청 시점에만 실행
  await connection();
  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Component에서는 쿠키를 쓸 수 없다. 세션 갱신은 proxy가 담당하므로 무시해도 된다.
        }
      },
    },
  });
}
