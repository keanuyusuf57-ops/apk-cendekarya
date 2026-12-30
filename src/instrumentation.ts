export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { periksaEnv } = await import("@/lib/env");
  periksaEnv();
}
