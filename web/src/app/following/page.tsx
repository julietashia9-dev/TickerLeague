import type { Metadata } from "next";
import { Following } from "@/components/manager";

export const metadata: Metadata = { title: "Following" };
export default function Page() {
  return <Following />;
}
