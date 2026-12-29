import { eq } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, publicUser, verifyPassword } from "@/lib/auth";
import { ApiError, assertEmail, json, safeRoute } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return safeRoute(async () => {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const email = assertEmail(body.email);
    const password = String(body.password ?? "");
    if (password.length === 0) throw new ApiError(400, "Password is required");

    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new ApiError(401, "Email or password is incorrect");
    }

    await createSession(user.id);
    return json({ user: publicUser(user) });
  });
}
