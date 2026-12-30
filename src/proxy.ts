import { NextResponse, type NextRequest } from "next/server";
import { asalSama } from "@/lib/asal";

export function proxy(request: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method) || asalSama(request.headers)) return NextResponse.next();
  return NextResponse.json({ error: "Permintaan dari situs lain ditolak." }, { status: 403 });
}

export const config = { matcher: "/api/:path*" };
