import type { Metadata } from "next";
import { Rules } from "@/components/rules";

export const metadata: Metadata = { title: "Rules" };
export default function Page() {
  return <Rules />;
}
