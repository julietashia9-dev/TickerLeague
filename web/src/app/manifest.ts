import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.name, short_name: brand.name, description: brand.description, start_url: "/matchday", display: "standalone",
    background_color: "#17342a", theme_color: "#17342a",
    icons: [192, 512].map((n) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png", purpose: "any" as const })),
  };
}
