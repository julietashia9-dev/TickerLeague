import type { Metadata } from "next";
import { TableScreen } from "@/components/table-screen";

export const metadata: Metadata = { title: "Table" };
export default function Page() {
  return <TableScreen />;
}
