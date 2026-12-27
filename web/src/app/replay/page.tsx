import type { Metadata } from "next";
import { Replay } from "@/components/replay";

export const metadata: Metadata = { title: "Season replay" };
export default function Page() {
  return <Replay />;
}
