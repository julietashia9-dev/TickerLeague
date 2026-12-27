import type { Metadata } from "next";
import { AddMoney } from "@/components/money";

export const metadata: Metadata = { title: "Add money" };
export default function Page() {
  return <AddMoney />;
}
