import type { NextConfig } from "next";

// output: "export" ทำให้ได้เว็บแบบ static เปิดเดโมได้โดยไม่ต้องมีเซิร์ฟเวอร์หรือ API key
// GitHub Pages เสิร์ฟใต้ /<ชื่อ repo> จึงตั้ง NEXT_BASE_PATH ตอน build ใน workflow
const nextConfig: NextConfig = {
  output: "export",
  basePath: process.env.NEXT_BASE_PATH || undefined,
  images: { unoptimized: true },
};

export default nextConfig;
