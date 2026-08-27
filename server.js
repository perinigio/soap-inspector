const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const capturedRequests = [];
const MAX_REQUESTS = 200;
const sseClients = [];

function broadcast(data) {
  const msg = `data: ${JSON.stringify(data)}\n\n`;
  sseClients.forEach((res) => res.write(msg));
}

// Parse raw body
app.use((req, res, next) => {
  let raw = "";
  req.setEncoding("utf8");
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", () => {
    req.rawBody = raw;
    next();
  });
});

// SSE live feed
app.get("/__inspector/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  sseClients.push(res);
  req.on("close", () => {
    const i = sseClients.indexOf(res);
    if (i !== -1) sseClients.splice(i, 1);
  });
});

// API: get all
app.get("/__inspector/requests", (req, res) => {
  res.json(capturedRequests);
});

// API: clear
app.delete("/__inspector/requests", (req, res) => {
  capturedRequests.length = 0;
  broadcast({ type: "clear" });
  res.json({ ok: true });
});

// UI
app.get("/__inspector", (req, res) => {
  res.sendFile(path.join(__dirname, "ui.html"));
});

// Catch-all: cattura qualsiasi chiamata su qualsiasi path e risponde 200
app.all("*", (req, res) => {
  const entry = {
    id: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
    timestamp: new Date().toISOString(),
    method: req.method,
    url: req.originalUrl,
    headers: req.headers,
    body: req.rawBody || "",
  };

  capturedRequests.unshift(entry);
  if (capturedRequests.length > MAX_REQUESTS) capturedRequests.pop();
  broadcast({ type: "request", entry });

  // Risposta SOAP minima valida per non far andare in errore xadmin
  res.setHeader("Content-Type", "text/xml; charset=utf-8");
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
  <soapenv:Body>
    <inspectorAck>received</inspectorAck>
  </soapenv:Body>
</soapenv:Envelope>`);
});

app.listen(PORT, () => {
  console.log(`\n✅  SOAP Inspector running on port ${PORT}`);
  console.log(`   UI: http://localhost:${PORT}/__inspector`);
  console.log(`   Cattura qualsiasi chiamata in arrivo su qualsiasi path\n`);
});
