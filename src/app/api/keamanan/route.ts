import * as layanan from "@/server/keamanan";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const POST = periksa(skema["keamanan"], layanan.POST);
