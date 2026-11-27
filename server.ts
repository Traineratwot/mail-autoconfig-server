import { serve } from "bun";
import { readFileSync } from "fs";
import { join } from "path";
import { loadConfig, saveConfig, getDomainConfig, watchConfig } from "./config";
import { generateAutoconfigXml, generateAutodiscoverXml } from "./templates";
import { renderEditor } from "./editor";

// --- Config ---
const config = loadConfig();
watchConfig();

const port = parseInt(process.env.PORT || "3000");
const editorUser = process.env.EDITOR_USER;
const editorPass = process.env.EDITOR_PASS;
const shouldLog = process.env.LOG_REQUESTS === "true";

// --- Auth ---

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

function checkAuth(req: Request): boolean {
  if (!editorUser || !editorPass) return false;
  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Basic ")) return false;
  const decoded = atob(auth.slice(6));
  const colonIndex = decoded.indexOf(":");
  if (colonIndex === -1) return false;
  const login = decoded.slice(0, colonIndex);
  const password = decoded.slice(colonIndex + 1);
  return timingSafeEqual(login, editorUser) && timingSafeEqual(password, editorPass);
}

function unauthorizedResponse(): Response {
  return new Response("Unauthorized", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Mail Autoconfig Editor"' },
  });
}

// --- CORS headers ---
const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

// --- Log startup ---
console.log("Mail Autoconfig Server Configuration:");
console.log(`  Port: ${port}`);
console.log(`  Domains: ${Object.keys(config.domains).length} configured`);
console.log(`  Editor auth: ${editorUser ? "enabled" : "always required"}`);

// --- Server ---

serve({
  port,

  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (shouldLog) {
      console.log(`${new Date().toISOString()} ${req.method} ${path}`);
    }

    // CORS
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    // --- Health check (no auth) ---
    if (path === "/health" || path === "/") {
      if (path === "/") {
        return new Response(null, {
          status: 302,
          headers: { ...corsHeaders, Location: "/editor" },
        });
      }
      return new Response(JSON.stringify({
        status: "ok",
        service: "mail-autoconfig",
        timestamp: new Date().toISOString(),
        domains: Object.keys(config.domains),
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // --- Thunderbird autoconfig (no auth) ---
    if (path === "/mail/config-v1.1.xml") {
      const email = url.searchParams.get("emailaddress");
      if (!email) {
        return new Response("Email required", { status: 400, headers: corsHeaders });
      }
      const domain = email.split("@")[1];
      if (!domain) {
        return new Response("Invalid email", { status: 400, headers: corsHeaders });
      }
      const cfg = getDomainConfig(email);
      const xml = generateAutoconfigXml(email, domain, cfg);
      return new Response(xml, {
        headers: { ...corsHeaders, "Content-Type": "application/xml; charset=utf-8" },
      });
    }

    // --- .well-known autoconfig (no auth) ---
    if (path === "/.well-known/autoconfig/mail/config-v1.1.xml") {
      const email = url.searchParams.get("emailaddress");
      if (!email) {
        return new Response("Email required", { status: 400, headers: corsHeaders });
      }
      const domain = email.split("@")[1];
      if (!domain) {
        return new Response("Invalid email", { status: 400, headers: corsHeaders });
      }
      const cfg = getDomainConfig(email);
      const xml = generateAutoconfigXml(email, domain, cfg);
      return new Response(xml, {
        headers: { ...corsHeaders, "Content-Type": "application/xml; charset=utf-8" },
      });
    }

    // --- Outlook autodiscover JSON v2 (no auth) ---
    if (path.startsWith("/autodiscover/autodiscover.json/v1.0/") && req.method === "GET") {
      const requestedProtocol = url.searchParams.get("Protocol")?.toLowerCase();
      if (requestedProtocol === "autodiscoverv1") {
        const xmlUrl = new URL("/autodiscover/autodiscover.xml", url);
        if (req.headers.get("X-Forwarded-Proto") === "https") {
          xmlUrl.protocol = "https:";
        }
        return new Response(JSON.stringify({
          Protocol: "AutodiscoverV1",
          Url: xmlUrl.toString(),
        }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({
        ErrorCode: "InvalidProtocol",
        ErrorMessage: "The given protocol value is invalid. Supported values are 'AutodiscoverV1'",
      }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // --- Outlook autodiscover XML (no auth) ---
    if (path === "/autodiscover/autodiscover.xml") {
      let email: string | null = null;

      if (req.method === "POST") {
        const body = await req.text();
        const emailMatch = body.match(/<EMailAddress>([^<]+)<\/EMailAddress>/);
        email = emailMatch ? emailMatch[1] : null;
      } else if (req.method === "GET") {
        email = url.searchParams.get("Email") || url.searchParams.get("email");
      }

      if (!email) {
        return new Response("Email required", { status: 400, headers: corsHeaders });
      }

      const cfg = getDomainConfig(email);
      const xml = generateAutodiscoverXml(email, cfg);
      return new Response(xml, {
        headers: { ...corsHeaders, "Content-Type": "application/xml; charset=utf-8" },
      });
    }

    // --- Outlook SOAP (stub, no auth) ---
    if (path === "/autodiscover/autodiscover.svc") {
      const soapResponse = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"
  xmlns:a="http://www.w3.org/2005/08/addressing">
  <s:Header>
    <a:Action s:mustUnderstand="1">http://schemas.microsoft.com/exchange/2010/Autodiscover/Autodiscover/GetDomainConfiguration</a:Action>
  </s:Header>
  <s:Body>
    <GetDomainConfigurationResponseMessage xmlns="http://schemas.microsoft.com/exchange/2010/Autodiscover">
      <Response>
        <ErrorCode>NoError</ErrorCode>
      </Response>
    </GetDomainConfigurationResponseMessage>
  </s:Body>
</s:Envelope>`;
      return new Response(soapResponse, {
        headers: { ...corsHeaders, "Content-Type": "text/xml; charset=utf-8" },
      });
    }

    // --- Editor (auth required) ---
    if (path === "/editor") {
      if (!checkAuth(req)) return unauthorizedResponse();
      const cfg = loadConfig();
      return await renderEditor(cfg);
    }

    // --- Editor client script (auth required) ---
    if (path === "/editor-client.js") {
      if (!checkAuth(req)) return unauthorizedResponse();
      const clientPath = join(process.cwd(), "editor-client.ts");
      const clientCode = readFileSync(clientPath, "utf-8");
      const transpiler = new Bun.Transpiler({ loader: "ts" });
      const transpiled = transpiler.transformSync(clientCode);
      return new Response(transpiled, {
        headers: { ...corsHeaders, "Content-Type": "application/javascript; charset=utf-8" },
      });
    }

    // --- API: Get config (auth required) ---
    if (path === "/api/config" && req.method === "GET") {
      if (!checkAuth(req)) return unauthorizedResponse();
      const cfg = loadConfig();
      return new Response(JSON.stringify(cfg, null, 2), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // --- API: Save config (auth required) ---
    if (path === "/api/config" && req.method === "PUT") {
      if (!checkAuth(req)) return unauthorizedResponse();
      try {
        const body = await req.json();
        const result = saveConfig(body as any);
        if (result.success) {
          return new Response(JSON.stringify({ ok: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ error: result.error }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch {
        return new Response(JSON.stringify({ error: "Invalid JSON" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    return new Response("Not Found", { status: 404, headers: corsHeaders });
  },
});

console.log(`Mail autoconfig server running on port ${port}`);
