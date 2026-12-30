import * as layanan from "@/server/materi";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const GET = layanan.GET;
export const POST = periksa(skema["materi"], layanan.POST);
export const PATCH = periksa(skema["materi"], layanan.PATCH);
export const DELETE = periksa(skema["materi"], layanan.DELETE);
