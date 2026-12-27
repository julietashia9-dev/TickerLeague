import type { Metadata } from "next";
import { Matchday } from "@/components/matchday";

export const metadata: Metadata = { title: "Matchday" };
export default function Page() {
  return <Matchday />;
}
