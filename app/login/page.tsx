import type { Metadata } from "next";
import AuthFrame from "@/components/AuthFrame";
import LoginOptions from "@/components/LoginOptions";

export const metadata: Metadata = {
  title: "Sign in | Travio",
  description: "Optional email or Google sign-in for Travio.",
};

export default function LoginPage() {
  return (
    <AuthFrame>
      <LoginOptions />
    </AuthFrame>
  );
}
