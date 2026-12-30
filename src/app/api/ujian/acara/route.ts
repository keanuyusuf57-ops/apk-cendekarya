import * as layanan from "@/server/ujian-acara";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const GET = layanan.GET;
export const PATCH = periksa(skema["ujian/acara"], layanan.PATCH);
