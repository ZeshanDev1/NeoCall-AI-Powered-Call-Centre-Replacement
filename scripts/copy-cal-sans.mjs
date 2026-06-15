import { copyFileSync, existsSync, mkdirSync } from "fs"
import { dirname, join } from "path"
import { fileURLToPath } from "url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const source = join(root, "node_modules", "@fontsource", "cal-sans", "files", "cal-sans-latin-400-normal.woff2")
const targetDir = join(root, "app", "fonts")
const target = join(targetDir, "CalSans-Regular.woff2")

if (!existsSync(source)) {
  console.warn("[copy-cal-sans] @fontsource/cal-sans not installed yet, skipping")
  process.exit(0)
}

mkdirSync(targetDir, { recursive: true })
copyFileSync(source, target)
console.log("[copy-cal-sans] copied to app/fonts/CalSans-Regular.woff2")
