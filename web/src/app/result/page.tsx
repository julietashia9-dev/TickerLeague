import type { Metadata } from "next";
import { Result } from "@/components/result";

export const metadata: Metadata = { title: "Gameweek result" };
export default function Page() {
  return <Result />;
}
