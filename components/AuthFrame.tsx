import type { ReactNode } from "react";
import Logo from "@/components/Logo";

type AuthFrameProps = {
  children: ReactNode;
  title?: string;
  description?: string;
};

export default function AuthFrame({
  children,
  title = "Sign in to Travio.",
  description = "Sign in with email and password or Google. The trip planner remains available without logging in.",
}: AuthFrameProps) {
  return (
    <div className="auth-page">
      <header className="auth-header">
        <div className="shell auth-header-inner">
          <a className="brand" href="/" aria-label="Travio home">
            <Logo />
          </a>
          <a className="auth-back" href="/">
            Back to trip planner
          </a>
        </div>
      </header>

      <section className="auth-banner">
        <div className="shell auth-banner-inner">
          <p className="auth-eyebrow">TRAVIO ACCOUNT</p>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </section>

      <main className="auth-main shell">
        <section className="auth-card" aria-label="Account access">
          {children}
        </section>
      </main>

      <footer className="auth-footer shell">
        Accounts are optional. Saved trips are not linked to sign-in and remain
        available under the planner&apos;s current access model.
      </footer>
    </div>
  );
}
