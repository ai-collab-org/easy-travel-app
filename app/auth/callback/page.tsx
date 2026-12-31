import type { Metadata } from "next";
import AuthCallback from "@/components/AuthCallback";
import AuthFrame from "@/components/AuthFrame";

export const metadata: Metadata = {
  title: "Signing in | Travio",
};

export default function AuthCallbackPage() {
  return (
    <AuthFrame>
      <AuthCallback />
    </AuthFrame>
  );
}
