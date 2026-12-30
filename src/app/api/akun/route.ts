import * as layanan from "@/server/akun";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const GET = layanan.GET;
export const POST = periksa(skema["akun"], layanan.POST);
export const PATCH = periksa(skema["akun"], layanan.PATCH);
export const DELETE = periksa(skema["akun"], layanan.DELETE);
