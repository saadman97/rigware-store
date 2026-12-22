// Previews the whole store at http://localhost:8000 with a pretend backend that forgets everything on exit.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { load } = require("./google.js");

const root = path.join(__dirname, "..");
const port = Number(process.env.PORT || 8000);
const app = load();
app.state.props.set("SETTINGS", process.env.CLOSED ? "{}" : JSON.stringify({ price: 1000, deliveryDhaka: 80, deliveryOutside: 150, inStock: true }));
const types = { html: "text/html", css: "text/css", js: "text/javascript", svg: "image/svg+xml", webp: "image/webp", png: "image/png" };

http.createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (url === "/api") {
    let body = "";
    for await (const chunk of req) body += chunk;
    res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify(app.call(body || "{}")));
  }
  let file = path.join(root, url);
  if (!file.startsWith(root)) return res.writeHead(403).end();
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) return res.writeHead(404, { "content-type": "text/html" }).end(fs.readFileSync(path.join(root, "404.html")));
  let data = fs.readFileSync(file);
  if (url === "/js/config.js") data = String(data).replace(/api: ".*?"/, 'api: "/api"');
  res.writeHead(200, { "content-type": types[path.extname(file).slice(1)] || "application/octet-stream" }).end(data);
}).listen(port, () => console.log(`http://localhost:${port}  (sample prices, admin password: ${app.password})`));
