import { brand } from "@/config/brand";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6">
      <h1 className="border-b-8 border-brand pb-2 text-5xl font-bold">
        {brand.name}
      </h1>
    </main>
  );
}
