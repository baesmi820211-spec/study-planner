"use server";

import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 학습 블록 완료 표시를 바꾼다. RLS가 본인 블록만 바꾸도록 막는다 */
export async function setBlockCompleted(id: string, completed: boolean): Promise<{ error?: string }> {
  if (typeof id !== "string" || !UUID.test(id) || typeof completed !== "boolean") {
    return { error: "잘못된 요청입니다." };
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "로그인이 필요합니다." };

  const { data, error } = await supabase
    .from("study_blocks")
    .update({ is_completed: completed })
    .eq("id", id)
    .select("id");
  if (error) {
    console.error("[setBlockCompleted]", error);
    return { error: "저장하지 못했습니다. 잠시 후 다시 시도하세요." };
  }
  if (!data || data.length === 0) return { error: "일정을 찾을 수 없습니다. 새로고침해 보세요." };
  return {};
}
