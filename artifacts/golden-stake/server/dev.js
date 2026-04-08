/**
 * Dev server: starts expo (Metro + web) and proxies the Replit-assigned PORT
 * to expo's web dev server so the preview shows the actual web app.
 *
 * Opens PORT immediately (returns a loading page) so Replit health checks pass,
 * then transparently proxies to expo once it's ready.
 */

const http = require("http");
const { spawn } = require("child_process");
const path = require("path");

const PORT = parseInt(process.env.PORT || "3000", 10);
const METRO_PORT = 8088;

const env = {
  ...process.env,
  EXPO_PACKAGER_PROXY_URL: `https://${process.env.REPLIT_EXPO_DEV_DOMAIN || ""}`,
  EXPO_PUBLIC_DOMAIN: process.env.REPLIT_DEV_DOMAIN || "",
  EXPO_PUBLIC_REPL_ID: process.env.REPL_ID || "",
  REACT_NATIVE_PACKAGER_HOSTNAME: process.env.REPLIT_DEV_DOMAIN || "",
};

const projectRoot = path.resolve(__dirname, "..");

let expoReady = false;

const LOADING_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="refresh" content="3" />
  <title>Starting…</title>
  <style>
    body { margin: 0; display: flex; align-items: center; justify-content: center;
           min-height: 100vh; background: #121212; color: #fff;
           font-family: -apple-system, sans-serif; }
    p { font-size: 1.1rem; opacity: 0.7; }
  </style>
</head>
<body><p>Starting app, please wait…</p></body>
</html>`;

function forwardRequest(req, res) {
  if (!expoReady) {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(LOADING_PAGE);
    return;
  }

  const headers = { ...req.headers };
  delete headers["origin"];
  delete headers["referer"];
  headers["host"] = `localhost:${METRO_PORT}`;

  const options = {
    hostname: "localhost",
    port: METRO_PORT,
    path: req.url,
    method: req.method,
    headers,
  };

  const proxy = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxy.on("error", (err) => {
    console.error("Proxy error:", err.message);
    if (!res.headersSent) res.writeHead(502);
    res.end("Bad Gateway");
  });

  req.pipe(proxy, { end: true });
}

const server = http.createServer(forwardRequest);
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Proxy listening on :${PORT} (loading page until expo is ready)`);
});

const expo = spawn(
  "pnpm",
  ["exec", "expo", "start", "--localhost", "--web", "--port", String(METRO_PORT)],
  { stdio: ["ignore", "pipe", "pipe"], cwd: projectRoot, env },
);

const READY_PATTERNS = [
  /Web Bundled/i,
  /Web is waiting on/i,
  /Logs for your project will appear/i,
  /Press \? │ show all commands/i,
];

let buffer = "";
function processStream(data) {
  buffer += data.toString();
  const lines = buffer.split("\n");
  buffer = lines.pop();

  for (const line of lines) {
    if (line.trim()) process.stdout.write(`[expo] ${line}\n`);

    if (!expoReady) {
      for (const re of READY_PATTERNS) {
        if (re.test(line)) {
          expoReady = true;
          console.log("Expo web ready — proxy now forwarding to Metro on :" + METRO_PORT);
          break;
        }
      }
    }
  }
}

if (expo.stdout) expo.stdout.on("data", processStream);
if (expo.stderr) expo.stderr.on("data", processStream);

expo.on("close", (code) => {
  console.log(`Expo exited with code ${code}`);
  process.exit(code || 0);
});

const cleanup = () => {
  expo.kill();
  process.exit(0);
};
process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);
process.on("SIGHUP", cleanup);
