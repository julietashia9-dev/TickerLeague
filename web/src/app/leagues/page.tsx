import type { Metadata } from "next";
import { Leagues } from "@/components/leagues";

export const metadata: Metadata = { title: "Mini-leagues" };
export default function Page() {
  return <Leagues />;
}
