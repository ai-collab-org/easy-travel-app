import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function forward(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const base = (process.env.PYTHON_API_URL ?? "").replace(/\/+$/, "");
  const token = process.env.INTERNAL_API_TOKEN ?? "";
  if (!base) {
    return NextResponse.json(
      { error: { code: "500", message: "PYTHON_API_URL is not set." } },
      { status: 500 },
    );
  }
  const { path } = await context.params;
  const suffix = path.join("/");
  const isHealth = suffix === "health";
  const target = new URL(
    isHealth ? `${base}/health` : `${base}/api/v1/${suffix}`,
  );
  const incoming = new URL(request.url);
  incoming.searchParams.forEach((value, key) => target.searchParams.set(key, value));

  const headers: Record<string, string> = {
    "X-Internal-Token": token,
    "X-Request-ID": crypto.randomUUID(),
    "X-App-Origin": incoming.origin,
  };
  const contentType = request.headers.get("content-type");
  if (contentType) headers["content-type"] = contentType;

  const method = request.method.toUpperCase();
  let body: ArrayBuffer | undefined;
  if (method !== "GET" && method !== "HEAD") {
    body = await request.arrayBuffer();
  }

  try {
    const res = await fetch(target, {
      method,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(190_000),
    });
    const outHeaders = new Headers();
    const pass = ["content-type", "content-disposition", "cache-control"];
    for (const key of pass) {
      const value = res.headers.get(key);
      if (value) outHeaders.set(key, value);
    }
    return new Response(res.body, { status: res.status, headers: outHeaders });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "502",
          message: "The Python backend did not respond.",
        },
      },
      { status: 502 },
    );
  }
}

export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  return forward(request, context);
}

export async function POST(request: Request, context: { params: Promise<{ path: string[] }> }) {
  return forward(request, context);
}
