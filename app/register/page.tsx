import type { Metadata } from "next";
import AuthFrame from "@/components/AuthFrame";
import EmailRegistration from "@/components/EmailRegistration";

export const metadata: Metadata = {
  title: "Create account | Travio",
  description: "Create an optional Travio account with email and password.",
};

export default function RegisterPage() {
  return (
    <AuthFrame
      title="Create your Travio account."
      description="Register with email and password. The planner remains available without an account."
    >
      <EmailRegistration />
    </AuthFrame>
  );
}
