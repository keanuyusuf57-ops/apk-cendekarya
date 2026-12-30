import * as layanan from "@/server/tugas";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const GET = layanan.GET;
export const POST = periksa(skema["tugas"], layanan.POST);
export const PATCH = periksa(skema["tugas"], layanan.PATCH);
export const DELETE = periksa(skema["tugas"], layanan.DELETE);
