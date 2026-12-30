import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { ModerationQueue } from "@/components/ModerationQueue";

export default async function AdminModerationPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin" || !session.platformAdmin) redirect("/admin");
  return <ModerationQueue />;
}
