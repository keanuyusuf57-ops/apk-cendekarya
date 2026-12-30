import * as layanan from "@/server/ujian-ikuti";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const GET = layanan.GET;
export const POST = periksa(skema["ujian/ikuti"], layanan.POST);
