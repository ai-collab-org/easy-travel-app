import type { ScreenState } from "@/lib/screen";

export default function StatePanel({
  state,
}: {
  state: Exclude<ScreenState, { kind: "ready" }>;
}) {
  if (state.kind === "missing-setting") {
    return (
      <div className="state state-missing" role="status">
        <p className="eyebrow">Configuration needed</p>
        <h2 className="state-title">A setting is missing</h2>
        <p className="state-body">
          The app cannot reach the Python backend because this value is not set. Add it to
          <code> .env.local</code> and restart both servers.
        </p>
        <code className="state-code">{state.setting}</code>
      </div>
    );
  }

  if (state.kind === "supabase-error") {
    return (
      <div className="state state-error" role="alert">
        <p className="eyebrow">Backend error</p>
        <h2 className="state-title">The Python backend did not answer</h2>
        <p className="state-body">
          The page is working; the API call is not. Check that the Python service is running on port 8000.
        </p>
        <code className="state-code">{state.message}</code>
        <a className="btn btn-ghost" href="/">
          Try again
        </a>
      </div>
    );
  }

  return (
    <div className="state state-empty" role="status">
      <p className="eyebrow">Connected</p>
      <h2 className="state-title">The table is empty</h2>
      <p className="state-body">
        The Python backend answered, and there are no plans yet. Build one below and it
        will stay here when you refresh.
      </p>
    </div>
  );
}
