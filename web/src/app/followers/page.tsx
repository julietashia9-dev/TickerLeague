import type { Metadata } from "next";
import { Followers } from "@/components/manager";

export const metadata: Metadata = { title: "My followers" };
export default function Page() {
  return <Followers />;
}
