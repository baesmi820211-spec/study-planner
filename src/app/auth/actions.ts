"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string };

function readCredentials(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "이메일과 비밀번호를 입력하세요." } as const;
  if (password.length < 6) return { error: "비밀번호는 6자 이상이어야 합니다." } as const;
  return { email, password } as const;
}

export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const creds = readCredentials(formData);
  if ("error" in creds) return { error: creds.error };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(creds);
  if (error) {
    return {
      error:
        error.code === "email_not_confirmed"
          ? "이메일 인증을 먼저 완료하세요."
          : "이메일 또는 비밀번호가 올바르지 않습니다.",
    };
  }

  redirect("/");
}

export async function signup(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const creds = readCredentials(formData);
  if ("error" in creds) return { error: creds.error };
  if (creds.password !== String(formData.get("passwordConfirm") ?? "")) {
    return { error: "비밀번호가 일치하지 않습니다." };
  }

  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...creds,
    options: { emailRedirectTo: `${origin}/auth/confirm` },
  });
  if (error) return { error: error.message };

  // Supabase에서 이메일 인증(Confirm email)을 꺼 두면 바로 세션이 생긴다.
  if (data.session) redirect("/");
  return { message: "인증 메일을 보냈습니다. 메일의 링크를 눌러 가입을 완료하세요." };
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
