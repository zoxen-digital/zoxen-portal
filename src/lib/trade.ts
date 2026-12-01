import { auditSite, deliverable } from "./outreach/audit";
import { cleanSiteUrl } from "./demos";
import { TradeContact } from "@/models/TradeContact";

/** Looks up public emails for companies not checked yet; returns how many were checked. */
export async function findEmails(limit: number, deadline: number) {
  const batch = await TradeContact.find({ lookup: "" }).sort({ createdAt: 1 }).limit(limit).lean<{ _id: unknown; website: string }[]>();
  let checked = 0;
  for (let i = 0; i < batch.length && Date.now() < deadline; i += 4) {
    await Promise.all(
      batch.slice(i, i + 4).map(async (c) => {
        const r = await auditSite(c.website).catch(() => null);
        if (!r || !r.audit.reachable) {
          await TradeContact.updateOne({ _id: c._id }, { $set: { lookup: "down" } });
        } else {
          let email = "";
          for (const e of r.emails.slice(0, 4)) {
            if (await deliverable(e)) {
              email = e;
              break;
            }
          }
          await TradeContact.updateOne({ _id: c._id }, { $set: { lookup: email ? "found" : "none", email } });
        }
        checked++;
      })
    );
  }
  return checked;
}

/** "Name, website, country" or "Name, website, country, email" per line. */
export function parseLines(text: string) {
  const out: { company: string; website: string; country: string; email: string }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const parts = line.split(/[,\t]/).map((p) => p.trim());
    if (parts.length < 2) continue;
    const website = cleanSiteUrl(parts[1] || "");
    if (!parts[0] || !website) continue;
    const email = (parts[3] || "").toLowerCase();
    out.push({ company: parts[0].slice(0, 100), website, country: (parts[2] || "").slice(0, 40), email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "" });
  }
  return out;
}
