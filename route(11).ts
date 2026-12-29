import { destroySession } from "@/lib/auth";
import { json, safeRoute } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST() {
  return safeRoute(async () => {
    await destroySession();
    return json({ ok: true });
  });
}
