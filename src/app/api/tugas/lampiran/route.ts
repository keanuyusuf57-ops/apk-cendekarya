import * as lampiran from "@/server/tugas-lampiran";
import { periksa } from "@/lib/rute";
import { skema } from "@/lib/validasi";

export const dynamic = "force-dynamic";
export const GET = lampiran.GET;
export const POST = periksa(skema["tugas/lampiran"], lampiran.POST);
export const DELETE = lampiran.DELETE;
