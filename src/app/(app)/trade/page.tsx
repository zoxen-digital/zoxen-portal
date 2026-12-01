import { ADMIN, pageUser } from "@/lib/session";
import { TradeList } from "@/components/TradeList";

export const metadata = { title: "MacBook Trade" };

export default async function TradePage() {
  await pageUser(ADMIN);
  return <TradeList />;
}
