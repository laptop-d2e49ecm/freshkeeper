import { getCurrentUser } from "@/lib/auth";
import { FreshKeeperApp } from "@/components/FreshKeeperApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  return <FreshKeeperApp initialUser={user} />;
}
