import * as layanan from "@/server/tutor";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const POST = periksa(skema["tutor"], layanan.POST);
export const GET = layanan.GET;
export const PUT = periksa(skema["tutor"], layanan.PUT);
