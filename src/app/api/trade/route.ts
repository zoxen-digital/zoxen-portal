import { dbConnect } from "@/lib/db";
import { error, handle, json } from "@/lib/api";
import { ADMIN, apiUser } from "@/lib/session";
import { escapeRegex } from "@/lib/utils";
import { findEmails, parseLines } from "@/lib/trade";
import { TRADE_STATUSES, TradeContact } from "@/models/TradeContact";

export const maxDuration = 60;

export const GET = handle(async (req: Request) => {
  await apiUser(ADMIN);
  const u = new URL(req.url);
  const status = u.searchParams.get("status") || "";
  const q = (u.searchParams.get("q") || "").trim().slice(0, 80);
  const filter: Record<string, unknown> = {};
  if (status === "noemail") filter.email = "";
  else if ((TRADE_STATUSES as readonly string[]).includes(status)) Object.assign(filter, { status, email: { $ne: "" } });
  if (q) {
    const rx = { $regex: escapeRegex(q), $options: "i" };
    filter.$or = [{ company: rx }, { website: rx }, { email: rx }, { country: rx }];
  }
  await dbConnect();
  const [items, counts, pending] = await Promise.all([
    TradeContact.find(filter).sort({ status: 1, company: 1 }).limit(1000).lean(),
    TradeContact.aggregate([{ $match: { email: { $ne: "" } } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    TradeContact.countDocuments({ lookup: "" }),
  ]);
  const noEmail = await TradeContact.countDocuments({ email: "" });
  return json({ items, counts: { ...Object.fromEntries(counts.map((c: { _id: string; n: number }) => [c._id, c.n])), noemail: noEmail }, pending });
});

/** Add companies (one per line: name, website, country[, email]) or look up emails for unchecked ones. */
export const POST = handle(async (req: Request) => {
  await apiUser(ADMIN);
  const b = await req.json().catch(() => ({}));
  await dbConnect();
  if (b.action === "find-emails") {
    const checked = await findEmails(16, Date.now() + 50_000);
    return json({ checked, pending: await TradeContact.countDocuments({ lookup: "" }) });
  }
  const rows = parseLines(String(b.text || ""));
  if (!rows.length) return error("Write one company per line: Name, website, country");
  let added = 0;
  for (const r of rows) {
    const res = await TradeContact.updateOne(
      { website: r.website },
      { $setOnInsert: { company: r.company, website: r.website, country: r.country, email: r.email, lookup: r.email ? "found" : "" } },
      { upsert: true }
    );
    if (res.upsertedCount) added++;
  }
  return json({ added, skipped: rows.length - added }, 201);
});
