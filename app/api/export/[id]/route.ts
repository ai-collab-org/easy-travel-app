import { NextResponse } from "next/server";
import { readSupabaseConfig } from "@/lib/config";
import { buildPdf, buildWorkbook, exportFilename } from "@/lib/export";
import type { PlanRow } from "@/lib/screen";
import { createServerClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const format = new URL(request.url).searchParams.get("format") ?? "xlsx";
  if (format !== "xlsx" && format !== "pdf") {
    return NextResponse.json({ error: "Unknown download format." }, { status: 400 });
  }

  const config = readSupabaseConfig();
  if (!config.ok) {
    return NextResponse.json(
      { error: `Missing setting: ${config.setting}` },
      { status: 500 },
    );
  }

  const supabase = createServerClient(config.url, config.key);
  const { data, error } = await supabase
    .from("plans")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Plan not found." }, { status: 404 });
  }

  const row = data as PlanRow;
  const bytes =
    format === "pdf" ? await buildPdf(row) : await buildWorkbook(row);
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  return new Response(body, {
    headers: {
      "content-type":
        format === "pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${exportFilename(
        row,
        format,
      )}"`,
      "cache-control": "no-store",
    },
  });
}
