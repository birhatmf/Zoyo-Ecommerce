import { NextResponse, type NextRequest } from "next/server";

import { requireRoleForApi } from "@/lib/auth";
import { isNkolayConfigured } from "@/lib/nkolay/config";
import { listTransactions } from "@/lib/nkolay/client";

export const dynamic = "force-dynamic";

const DATE_REGEX = /^\d{2}-\d{2}-\d{4}$/;

function isValidDate(value: string | null): value is string {
  return Boolean(value && DATE_REGEX.test(value));
}

/** Nkolay işlem listeleme / sorgulama. Yalnızca ADMIN. */
export async function GET(request: NextRequest) {
  const admin = await requireRoleForApi("ADMIN");
  if (!admin) {
    return NextResponse.json({ error: "Bu işlem için yetkiniz yok." }, { status: 401 });
  }

  if (!(await isNkolayConfigured())) {
    return NextResponse.json(
      { error: "Ödeme altyapısı yapılandırılmadı." },
      { status: 503 },
    );
  }

  const params = request.nextUrl.searchParams;
  const startDate = params.get("startDate");
  const endDate = params.get("endDate");

  if (!isValidDate(startDate) || !isValidDate(endDate)) {
    return NextResponse.json(
      { error: "startDate ve endDate gg-aa-yyyy biçiminde gerekli." },
      { status: 400 },
    );
  }

  const clientRefCode = params.get("clientRefCode") ?? undefined;
  const result = await listTransactions({ startDate, endDate, clientRefCode });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error || "Banka sorgusu başarısız.", detail: result.data },
      { status: 502 },
    );
  }

  return NextResponse.json({ ok: true, data: result.data });
}
