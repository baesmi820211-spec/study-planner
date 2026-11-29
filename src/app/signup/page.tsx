import { AuthForm } from "@/components/auth-form";
import { signup } from "@/app/auth/actions";

export const metadata = { title: "회원가입 | Study Planner" };

export default function SignupPage() {
  return <AuthForm mode="signup" action={signup} />;
}
