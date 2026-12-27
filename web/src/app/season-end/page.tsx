import type { Metadata } from "next";
import { SeasonEnd } from "@/components/season-end";

export const metadata: Metadata = { title: "Season over" };
export default function Page() {
  return <SeasonEnd />;
}
