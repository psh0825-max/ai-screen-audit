import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Screen Audit — UX & Design Quality Scanner",
  description: "AI-powered UI/UX audit tool. Upload screenshots, get actionable design feedback powered by GPT-4o Vision.",
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%233b6fff'/><text x='50%' y='54%' dominant-baseline='middle' text-anchor='middle' font-size='18'>🔍</text></svg>",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
