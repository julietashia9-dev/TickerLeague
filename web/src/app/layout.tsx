import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Shell } from "@/components/shell";
import { brand } from "@/config/brand";
import { AppProvider } from "@/lib/app";
import "./globals.css";

const inter = localFont({ src: "../fonts/inter-latin-wght-normal.woff2", weight: "400 700", variable: "--font-inter" });
const score = localFont({ src: "../fonts/big-shoulders-display-latin-800-normal.woff2", weight: "800", variable: "--font-score" });
const kalam = localFont({ src: "../fonts/kalam-latin-400-normal.woff2", weight: "400", variable: "--font-kalam", preload: false });

export const metadata: Metadata = {
  title: { default: brand.name, template: `%s · ${brand.name}` },
  description: brand.description,
  applicationName: brand.name,
  appleWebApp: { capable: true, title: brand.name, statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf1ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0b120e" },
  ],
};

// Sets the theme before anything is drawn, so the page never flashes the wrong one.
const THEME = `try{var t=localStorage.getItem("theme");document.documentElement.dataset.theme=t==="light"||t==="dark"?t:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${score.variable} ${kalam.variable} antialiased`} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body>
        <AppProvider>
          <Shell>{children}</Shell>
        </AppProvider>
      </body>
    </html>
  );
}
