// Must load before the schema below is compiled (recycle bin for deletions).
import "@/lib/trash-plugin";
import { Schema, model, models, type Model } from "mongoose";

export const TRADE_STATUSES = ["new", "sent", "replied", "no"] as const;

/** A company on the temporary "MacBook trade" mailing list (one person mails them by hand from Gmail). */
const TradeContactSchema = new Schema(
  {
    company: { type: String, required: true, trim: true },
    website: { type: String, required: true, unique: true, trim: true },
    country: { type: String, default: "" },
    /** Public email found on their website (empty until found). */
    email: { type: String, default: "" },
    /** "" = not checked yet, "found", "none" = no public email, "down" = site did not load. */
    lookup: { type: String, default: "" },
    status: { type: String, enum: TRADE_STATUSES, default: "new" },
    sentAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const TradeContact: Model<any> = models.TradeContact || model("TradeContact", TradeContactSchema);
