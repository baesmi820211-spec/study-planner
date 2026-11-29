import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { login } from "@/app/auth/actions";

export const metadata = { title: "로그인 | Study Planner" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense fallback={<AuthForm mode="login" action={login} />}>
      <LoginForm searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginForm({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { error } = await searchParams;
  const initialError =
    error === "confirm" ? "이메일 인증에 실패했습니다. 다시 시도하세요." : undefined;
  return <AuthForm mode="login" action={login} initialError={initialError} />;
}
