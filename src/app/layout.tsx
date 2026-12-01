import type { Metadata, Viewport } from "next";
import "@fontsource/noto-sans-thai/400.css";
import "@fontsource/noto-sans-thai/500.css";
import "@fontsource/noto-sans-thai/600.css";
import "@fontsource/noto-sans-thai/700.css";
import "@fontsource/noto-sans-thai/800.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "ONE DAY THAI LIFE — เที่ยวไทยหนึ่งวัน ในแบบของคุณ",
  description:
    "จัดแผนเที่ยวกรุงเทพฯ หนึ่งวันจากความชอบ เวลา งบ และข้อจำกัดของคุณ พร้อมบอกเวลาเดินทางและให้เปลี่ยนกิจกรรมได้ก่อนออกเที่ยว",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFCF7",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="th">
      <body className="antialiased">{children}</body>
    </html>
  );
}
