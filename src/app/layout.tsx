import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Labelmaker — Product Label Designer",
  description:
    "SKU-driven product label design and printing: scan, add packed quantity, print.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
