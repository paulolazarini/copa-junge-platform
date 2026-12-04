import localFont from "next/font/local";
import { Inter } from "next/font/google";

export const bebas = localFont({
  src: [
    { path: "../fonts/bebas-neue-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/bebas-neue-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-bebas",
  display: "swap",
});

export const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});
