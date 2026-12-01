// สร้างเดโมไฟล์เดียว (dist-demo/index.html) จากคอมโพเนนต์ชุดเดียวกับแอป Next.js
// ใช้สำหรับเปิดดูแบบไม่ต้องติดตั้ง/ไม่ต้องมีเซิร์ฟเวอร์
import { build } from "esbuild";
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
mkdirSync(path.join(root, "dist-demo"), { recursive: true });
execSync(`npx @tailwindcss/cli -i src/app/globals.css -o dist-demo/app.css --minify`, { cwd: root, stdio: "inherit" });
const r = await build({
  entryPoints: [path.join(root, "scripts/demo-entry.tsx")],
  bundle: true,
  minify: true,
  format: "iife",
  write: false,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_LONGDO_KEY": '""', "process.env.NEXT_PUBLIC_MAP_PACK": '"map-pack.json"' },
  alias: { "@": path.join(root, "src") },
  target: "es2020",
  // CSS ของแผนที่ฝังใน <style> ด้านล่างแทน
  loader: { ".css": "empty" },
});
const js = r.outputFiles[0].text.replace(/<\/script/g, "<\\/script");
const css = readFileSync(path.join(root, "dist-demo/app.css"), "utf8") + readFileSync(path.join(root, "node_modules/maplibre-gl/dist/maplibre-gl.css"), "utf8");
// กันพลาด: ห้ามมีการอ้าง process ค้างในบันเดิล
if (/\bprocess\.env\b/.test(js)) throw new Error("bundle still references process.env");
const html = `<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>ONE DAY THAI LIFE — เที่ยวไทยหนึ่งวัน ในแบบของคุณ</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;700&family=Noto+Sans+Thai:wght@400;500;600;700;800&display=swap">
<style>${css}</style></head>
<body class="antialiased"><div id="root"></div><script>${js}</script></body></html>`;
writeFileSync(path.join(root, "dist-demo/index.html"), html);
// รูปถ่ายของร้าน (public/photos) ต้องอยู่ข้างไฟล์ html
cpSync(path.join(root, "public/photos"), path.join(root, "dist-demo/photos"), { recursive: true });
// แพ็กแผนที่ (ใหญ่ ~10 MB) สร้างครั้งเดียว: node scripts/build-map-pack.mjs
if (!existsSync(path.join(root, "dist-demo/map-pack.json"))) execSync("node scripts/build-map-pack.mjs", { cwd: root, stdio: "inherit" });
// ฉบับ Claude artifact: หน้าถูกห่อด้วย <html><head><body> ให้อัตโนมัติ จึงเขียนเฉพาะเนื้อหา
writeFileSync(
  path.join(root, "dist-demo/artifact.html"),
  `<title>ONE DAY THAI LIFE</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;700&family=Noto+Sans+Thai:wght@400;500;600;700;800&display=swap">
<style>${css}</style>
<div id="root" class="antialiased"></div><script>${js}</script>`,
);
console.log("dist-demo/index.html", (html.length / 1024).toFixed(0) + " KB");
