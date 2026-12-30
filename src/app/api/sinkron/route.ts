import * as layanan from "@/server/sinkron";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const POST = periksa(skema["sinkron"], layanan.POST);
