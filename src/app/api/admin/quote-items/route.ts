import { NextRequest, NextResponse } from "next/server";
import { isQuoteAdminRequest, preflight, withCors } from "@/lib/intranet-auth";
import { standardItems } from "@/lib/quote/standard-items";

// 인트라넷 견적 화면의 품목 고르기 목록(표준 품목·기본 규격·수량·단가).

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}

export async function GET(request: NextRequest) {
  const authed = await isQuoteAdminRequest(request);
  if (!authed) {
    return withCors(request, NextResponse.json({ error: "인증이 필요합니다" }, { status: 401 }));
  }
  return withCors(request, NextResponse.json({ items: standardItems() }));
}
