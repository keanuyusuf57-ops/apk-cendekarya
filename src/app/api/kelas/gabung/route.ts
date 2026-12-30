import * as layanan from "@/server/kelas-gabung";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const POST = periksa(skema["kelas/gabung"], layanan.POST);
