import type { Metadata } from "next";
import { Status } from "@/components/status";

export const metadata: Metadata = { title: "Gameweek status" };
export default function Page() {
  return <Status />;
}
