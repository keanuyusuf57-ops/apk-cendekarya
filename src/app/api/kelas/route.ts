import * as layanan from "@/server/kelas";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const GET = layanan.GET;
export const POST = periksa(skema["kelas"], layanan.POST);
export const PATCH = periksa(skema["kelas"], layanan.PATCH);
export const DELETE = periksa(skema["kelas"], layanan.DELETE);
