import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AssetPage } from "@/components/asset-page";
import { Bones } from "@/components/ui";
import { ASSETS } from "@/game/assets";

type Props = { params: Promise<{ code: string }> };
const find = (code: string) => ASSETS.find((a) => a.code.toLowerCase() === code);

export const generateStaticParams = () => ASSETS.map((a) => ({ code: a.code.toLowerCase() }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: find((await params).code)?.name };
}
async function Shown({ params }: Props) {
  const { code } = await params;
  if (!find(code)) notFound();
  return <AssetPage code={code} />;
}
export default function Page(props: Props) {
  return (
    <Suspense fallback={<Bones tall rows={3} />}>
      <Shown {...props} />
    </Suspense>
  );
}
