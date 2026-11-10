export type Stage = "to_call" | "contacted" | "promised" | "settled";

export type Outcome = "no_answer" | "spoke" | "promise" | "settled";

export type HistoryEntry = {
  at: string;
  caller: string;
  outcome: string;
  note: string;
};

export type Loan = {
  id: number;
  created_at: string;
  borrower_name: string;
  loan_reference: string;
  phone: string;
  amount_owed: number;
  currency: string;
  due_date: string;
  stage: Stage;
  last_caller: string | null;
  last_note: string | null;
  last_contact_at: string | null;
  promised_date: string | null;
  settled_at: string | null;
  history: HistoryEntry[];
};

export const STAGE_LABELS: Record<Stage, string> = {
  to_call: "To call",
  contacted: "Contacted",
  promised: "Promised",
  settled: "Settled",
};

export const OUTCOME_LABELS: Record<Outcome, string> = {
  no_answer: "No answer",
  spoke: "Spoke, no promise",
  promise: "Promise to pay",
  settled: "Settled in full",
};

export const CALLERS = ["Aisha Khan", "Rohan Mehta", "Meera Sane", "Vikram Joshi"];

export const QUIET_DAYS = 7;

export type EnvInput = {
  url?: string;
  key?: string;
};

export type ConfigResult =
  | { ok: true; url: string; key: string }
  | { ok: false; missing: string[] };

export function resolveConfig(env: EnvInput): ConfigResult {
  const missing: string[] = [];
  if (!env.url || env.url.trim() === "") missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!env.key || env.key.trim() === "") {
    missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }
  if (missing.length > 0) return { ok: false, missing };
  return { ok: true, url: env.url!.trim(), key: env.key!.trim() };
}

export type BoardStateInput = {
  configOk: boolean;
  loading: boolean;
  error: string | null;
  activeCount: number;
};

export type BoardState = "missing_config" | "loading" | "error" | "empty" | "ready";

export function resolveBoardState(input: BoardStateInput): BoardState {
  if (!input.configOk) return "missing_config";
  if (input.loading) return "loading";
  if (input.error) return "error";
  if (input.activeCount === 0) return "empty";
  return "ready";
}

export const BOARD_STATE_COPY: Record<
  Exclude<BoardState, "ready">,
  { eyebrow: string; title: string; body: string }
> = {
  missing_config: {
    eyebrow: "Configuration",
    title: "A setting is missing",
    body: "This board cannot reach its database until the named setting exists in .env.local and the server is restarted.",
  },
  loading: {
    eyebrow: "Loading",
    title: "Fetching the book",
    body: "Reading the active loans, balances and the quiet list from Supabase.",
  },
  error: {
    eyebrow: "Connection",
    title: "The call to Supabase failed",
    body: "The database did not answer. The book is unchanged; try again once the connection is back.",
  },
  empty: {
    eyebrow: "Empty book",
    title: "No loans on the board yet",
    body: "Supabase answered correctly and the active book is empty. Add a loan and it will appear here.",
  },
};

export function formatInr(amount: number, withDecimals = false): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: withDecimals ? 2 : 0,
    maximumFractionDigits: withDecimals ? 2 : 0,
  }).format(amount);
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function daysBehind(dueDate: string, now: Date = new Date()): number {
  const due = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(due.getTime())) return 0;
  const diff = startOfDay(now) - startOfDay(due);
  return Math.max(0, Math.round(diff / 86_400_000));
}

export function isQuiet(
  lastContactAt: string | null,
  now: Date = new Date(),
  days: number = QUIET_DAYS,
): boolean {
  if (!lastContactAt) return true;
  const last = new Date(lastContactAt).getTime();
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= days * 86_400_000;
}

export function nextStage(outcome: Outcome): Stage {
  if (outcome === "settled") return "settled";
  if (outcome === "promise") return "promised";
  return "contacted";
}

export function formatRelative(value: string | null, now: Date = new Date()): string {
  if (!value) return "Never called";
  const then = new Date(value);
  if (Number.isNaN(then.getTime())) return "Unknown";
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? "day" : "days"} ago`;
  const weeks = Math.floor(days / 7);
  if (days < 30) return `${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;
  const months = Math.floor(days / 30);
  return `${months} ${months === 1 ? "month" : "months"} ago`;
}

export function formatDay(value: string | null): string {
  if (!value) return "No date";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "No date";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export type SplitBoard = {
  active: Loan[];
  quiet: Loan[];
  chasing: Loan[];
  totalOutstanding: number;
  quietOutstanding: number;
};

export function splitBoard(loans: Loan[], now: Date = new Date()): SplitBoard {
  const active = loans.filter((loan) => loan.settled_at === null);
  const quiet = active
    .filter((loan) => isQuiet(loan.last_contact_at, now))
    .sort((a, b) => {
      const aTime = a.last_contact_at ? new Date(a.last_contact_at).getTime() : 0;
      const bTime = b.last_contact_at ? new Date(b.last_contact_at).getTime() : 0;
      return aTime - bTime;
    });
  const chasing = active
    .filter((loan) => !isQuiet(loan.last_contact_at, now))
    .sort((a, b) => daysBehind(b.due_date, now) - daysBehind(a.due_date, now));
  return {
    active,
    quiet,
    chasing,
    totalOutstanding: active.reduce((sum, loan) => sum + Number(loan.amount_owed), 0),
    quietOutstanding: quiet.reduce((sum, loan) => sum + Number(loan.amount_owed), 0),
  };
}

export type OutcomeDraft = {
  caller: string;
  outcome: string;
  note: string;
  promisedDate: string;
};

export function validateOutcome(
  draft: OutcomeDraft,
  now: Date = new Date(),
): string | null {
  if (!draft.caller || draft.caller.trim() === "") {
    return "Choose who made the call.";
  }
  if (!(draft.outcome in OUTCOME_LABELS)) {
    return "Choose what happened on the call.";
  }
  if (!draft.note || draft.note.trim().length < 3) {
    return "Add a short note about what was said.";
  }
  if (draft.outcome === "promise") {
    if (!draft.promisedDate) return "Choose the date the borrower promised to pay.";
    const promised = new Date(`${draft.promisedDate}T23:59:59`);
    if (Number.isNaN(promised.getTime())) return "That promised date is not valid.";
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (promised.getTime() < today.getTime()) {
      return "The promised date cannot be in the past.";
    }
  }
  return null;
}
