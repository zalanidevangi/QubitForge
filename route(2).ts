import { eq } from "drizzle-orm";

import { db } from "@/db";
import { components } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ApiError, asBoolean, asOptionalNumber, asOptionalString, json, safeRoute } from "@/lib/http";
import { mapComponent, requireOwnedArchitecture, touch } from "@/lib/server/architectures";
import { COMPONENT_CATEGORIES } from "@/lib/types";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ componentId: string }> };

const CATEGORIES = new Set(COMPONENT_CATEGORIES.map((c) => c.value));

async function loadOwned(componentId: string) {
  const user = await requireUser();
  const rows = await db.select().from(components).where(eq(components.id, componentId)).limit(1);
  const component = rows[0];
  if (!component) throw new ApiError(404, "That component does not exist");
  await requireOwnedArchitecture(component.architectureId, user);
  return component;
}

export async function PATCH(req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { componentId } = await params;
    const component = await loadOwned(componentId);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const patch: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = asOptionalString(body.name, 120);
      if (name.length < 2) throw new ApiError(400, "Component name must be at least 2 characters");
      patch.name = name;
    }
    if (body.category !== undefined) {
      const category = String(body.category);
      if (!CATEGORIES.has(category as never)) throw new ApiError(400, "Unknown component category");
      patch.category = category;
    }
    if (body.quantity !== undefined)
      patch.quantity = Math.round(asOptionalNumber(body.quantity, component.quantity, { min: 1, max: 100000 }));
    if (body.unitCostUsd !== undefined)
      patch.unitCostUsd = asOptionalNumber(body.unitCostUsd, component.unitCostUsd, { min: 0, max: 1e12 });
    if (body.supplier !== undefined) patch.supplier = asOptionalString(body.supplier, 120);
    if (body.notes !== undefined) patch.notes = asOptionalString(body.notes, 600);
    if (body.installed !== undefined) patch.installed = asBoolean(body.installed, component.installed);

    if (Object.keys(patch).length > 0) {
      await db.update(components).set(patch).where(eq(components.id, componentId));
    }
    await touch(component.architectureId);

    const updated = await db.select().from(components).where(eq(components.id, componentId)).limit(1);
    return json({ component: mapComponent(updated[0]) });
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { componentId } = await params;
    const component = await loadOwned(componentId);
    await db.delete(components).where(eq(components.id, componentId));
    await touch(component.architectureId);
    return json({ ok: true, id: componentId });
  });
}
