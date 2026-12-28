import type { Metadata } from "next";
import { InstallStep } from "@/components/install";
import { copy } from "@/copy";

export const metadata: Metadata = { title: copy.install.title };
export default function Page() {
  return <InstallStep />;
}
