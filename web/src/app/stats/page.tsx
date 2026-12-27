import type { Metadata } from "next";
import { StatsTable } from "@/components/stats-table";

export const metadata: Metadata = { title: "Statistics" };
export default function Page() {
  return <StatsTable />;
}
