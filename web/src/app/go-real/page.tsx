import type { Metadata } from "next";
import { GoReal } from "@/components/money";

export const metadata: Metadata = { title: "Real money" };
export default function Page() {
  return <GoReal />;
}
