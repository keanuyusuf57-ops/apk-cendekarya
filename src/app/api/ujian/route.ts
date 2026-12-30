import * as layanan from "@/server/ujian";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const GET = layanan.GET;
export const POST = periksa(skema["ujian"], layanan.POST);
export const PATCH = periksa(skema["ujian"], layanan.PATCH);
export const DELETE = periksa(skema["ujian"], layanan.DELETE);
