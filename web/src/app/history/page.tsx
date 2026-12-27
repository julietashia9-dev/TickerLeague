import type { Metadata } from "next";
import { GameweekHistory } from "@/components/gameweek-history";

export const metadata: Metadata = { title: "Gameweek history" };
export default function Page() {
  return <GameweekHistory />;
}
