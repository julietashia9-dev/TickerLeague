import type { Metadata } from "next";
import { Overall } from "@/components/overall";

export const metadata: Metadata = { title: "Leagues for everyone" };
export default function Page() {
  return <Overall />;
}
