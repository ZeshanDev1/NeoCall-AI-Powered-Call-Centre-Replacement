import https from "https"

function get(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
        let body = ""
        res.on("data", (chunk) => {
          body += chunk
        })
        res.on("end", () => resolve({ status: res.statusCode, body }))
      })
      .on("error", reject)
  })
}

const base = "https://neo-call-s3yw.vercel.app"
const home = await get(`${base}/`)
console.log("HOME status:", home.status)

const viewport = home.body.match(/name="viewport"[^>]*>/i)?.[0] ?? "NO VIEWPORT"
console.log("viewport:", viewport)

const cssLinks = [...home.body.matchAll(/href="(\/_next\/static\/[^"]+\.css)"/g)].map((m) => m[1])
console.log("css files:", cssLinks.length, cssLinks)

for (const link of cssLinks.slice(0, 3)) {
  const css = await get(`${base}${link}`)
  console.log("\nCSS", link)
  console.log(" status:", css.status, "bytes:", css.body.length)
  console.log(" hero-title:", /hero-title/.test(css.body))
  console.log(" text-4xl utility:", /\.text-4xl/.test(css.body))
  console.log(" lg:grid-cols-2:", /lg\\:grid-cols-2|grid-cols-2/.test(css.body))
  console.log(" calSans @font-face:", /calSans|Cal Sans|font-cal-sans/i.test(css.body))
  console.log(" clamp hero:", /clamp\(2\.25rem/.test(css.body))
  console.log(" max-w-7xl:", /max-w-7xl/.test(css.body))
}

const h1 = home.body.match(/<h1[^>]*class="([^"]*)"/)
console.log("\nh1 classes:", h1?.[1] ?? "NOT FOUND")

const htmlClass = home.body.match(/<html[^>]*class="([^"]*)"/)
console.log("html classes:", htmlClass?.[1]?.substring(0, 120) ?? "NOT FOUND")
