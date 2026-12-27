import type { Metadata } from "next";
import { ManagerPage } from "@/components/manager";

export const metadata: Metadata = { title: "Manager" };
export default function Page() {
  return <ManagerPage />;
}
