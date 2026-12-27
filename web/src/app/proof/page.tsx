import type { Metadata } from "next";
import { Proof } from "@/components/proof";

export const metadata: Metadata = { title: "Proof" };
export default function Page() {
  return <Proof />;
}
