import { dbConnect } from "@/lib/db";
import { error, handle, json, validId } from "@/lib/api";
import { ADMIN, apiUser } from "@/lib/session";
import { TRADE_STATUSES, TradeContact } from "@/models/TradeContact";

type Ctx = { params: Promise<{ id: string }> };

/** Change status (sent / replied / no / back to new) or fix the email by hand. */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  await apiUser(ADMIN);
  const { id } = await params;
  if (!validId(id)) return error("Not found", 404);
  const b = await req.json().catch(() => ({}));
  const set: Record<string, unknown> = {};
  if ((TRADE_STATUSES as readonly string[]).includes(b.status)) {
    set.status = b.status;
    if (b.status === "sent") set.sentAt = new Date();
    if (b.status === "new") set.sentAt = null;
  }
  if (typeof b.email === "string") {
    const e = b.email.trim().toLowerCase();
    if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return error("That email does not look right");
    Object.assign(set, { email: e, lookup: e ? "found" : "none" });
  }
  await dbConnect();
  const c = await TradeContact.findByIdAndUpdate(id, { $set: set }, { new: true }).lean();
  return c ? json(c) : error("Not found", 404);
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  await apiUser(ADMIN);
  const { id } = await params;
  if (!validId(id)) return error("Not found", 404);
  await dbConnect();
  await TradeContact.deleteOne({ _id: id });
  return json({ ok: true });
});
