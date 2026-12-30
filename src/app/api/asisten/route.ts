import * as layanan from "@/server/asisten";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const GET = layanan.GET;
export const POST = periksa(skema["asisten"], layanan.POST);
export const PATCH = periksa(skema["asisten"], layanan.PATCH);
