import { db } from "@/db";
import { components } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { asBoolean, asOptionalNumber, asOptionalString, asString, json, safeRoute } from "@/lib/http";
import { mapComponent, requireOwnedArchitecture, touch } from "@/lib/server/architectures";
import { COMPONENT_CATEGORIES } from "@/lib/types";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const CATEGORIES = new Set(COMPONENT_CATEGORIES.map((c) => c.value));

export async function POST(req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { id } = await params;
    const user = await requireUser();
    await requireOwnedArchitecture(id, user);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const name = asString(body.name, "Component name", { min: 2, max: 120 });
    const category = String(body.category ?? "other");

    const [row] = await db
      .insert(components)
      .values({
        architectureId: id,
        name,
        category: CATEGORIES.has(category as never) ? category : "other",
        quantity: Math.round(asOptionalNumber(body.quantity, 1, { min: 1, max: 100000 })),
        unitCostUsd: asOptionalNumber(body.unitCostUsd, 0, { min: 0, max: 1e12 }),
        supplier: asOptionalString(body.supplier, 120),
        notes: asOptionalString(body.notes, 600),
        installed: asBoolean(body.installed, false),
      })
      .returning();

    await touch(id);
    return json({ component: mapComponent(row) }, 201);
  });
}
