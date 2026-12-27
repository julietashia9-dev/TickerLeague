import type { Metadata } from "next";
import { PickName } from "@/components/sign-in";

export const metadata: Metadata = { title: "Pick a name" };
export default function Page() {
  return <PickName />;
}
