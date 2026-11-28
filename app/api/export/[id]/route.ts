import { NextResponse } from "next/server";
import { readSupabaseConfig } from "@/lib/config";
import { buildWorkbook, exportFilename } from "@/lib/export";
import type { PlanRow } from "@/lib/screen";
import { createServerClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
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

  const bytes = await buildWorkbook(data as PlanRow);
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  return new Response(body, {
    headers: {
      "content-type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${exportFilename(
        data as PlanRow,
      )}"`,
      "cache-control": "no-store",
    },
  });
}
