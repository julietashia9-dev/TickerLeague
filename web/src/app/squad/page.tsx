import type { Metadata } from "next";
import { SquadScreen } from "@/components/squad-screen";

export const metadata: Metadata = { title: "Squad" };
export default function Page() {
  return <SquadScreen />;
}
