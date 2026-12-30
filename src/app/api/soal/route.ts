import * as layanan from "@/server/soal";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const GET = layanan.GET;
export const POST = periksa(skema["soal"], layanan.POST);
export const PATCH = periksa(skema["soal"], layanan.PATCH);
export const DELETE = periksa(skema["soal"], layanan.DELETE);
