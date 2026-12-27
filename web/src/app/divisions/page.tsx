import type { Metadata } from "next";
import { Divisions } from "@/components/divisions";

export const metadata: Metadata = { title: "Divisions" };
export default function Page() {
  return <Divisions />;
}
