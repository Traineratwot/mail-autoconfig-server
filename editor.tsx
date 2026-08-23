import React from "react";
import { renderToReadableStream } from "react-dom/server";
import type { AppConfig, DomainConfig, ServerConfig } from "./config";

// --- CSS ---

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#f0f2f5;color:#1a1a2e;line-height:1.5}
.container{max-width:900px;margin:0 auto;padding:20px}
header{display:flex;justify-content:space-between;align-items:center;margin-bottom:24px;padding:16px 20px;background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
h1{font-size:20px;font-weight:600}
.section{background:#fff;border-radius:12px;padding:20px;margin-bottom:16px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.section-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
h2{font-size:16px;font-weight:600;margin-bottom:12px}
h3{font-size:14px;font-weight:600;margin-bottom:8px;color:#555}
.btn{padding:8px 16px;border:none;border-radius:8px;font-size:13px;font-weight:500;cursor:pointer;transition:all .15s}
.btn-primary{background:#2563eb;color:#fff}.btn-primary:hover{background:#1d4ed8}
.btn-primary:disabled{background:#93c5fd;cursor:not-allowed}
.btn-secondary{background:#e5e7eb;color:#374151}.btn-secondary:hover{background:#d1d5db}
.btn-danger{background:#fee2e2;color:#dc2626;margin-top:12px}.btn-danger:hover{background:#fecaca}
.field-row{display:flex;align-items:center;gap:12px;margin-bottom:8px}
.field-row label{width:120px;font-size:13px;color:#555;flex-shrink:0}
.field-row input,.field-row select{flex:1;padding:6px 10px;border:1px solid #d1d5db;border-radius:6px;font-size:13px}
.field-row input:focus,.field-row select:focus{outline:none;border-color:#2563eb;box-shadow:0 0 0 2px rgba(37,99,235,.15)}
.server-fields{margin-bottom:12px;padding:12px;background:#f9fafb;border-radius:8px}
.domain-form{padding:4px 0}
.domain-list{display:flex;flex-direction:column;gap:8px}
.domain-card{border:1px solid #e5e7eb;border-radius:8px;overflow:hidden}
.domain-card.expanded{border-color:#2563eb}
.domain-header{display:flex;align-items:center;gap:12px;padding:12px 16px;cursor:pointer;transition:background .15s}
.domain-header:hover{background:#f3f4f6}
.domain-name{font-weight:600;font-size:14px}
.domain-info{color:#888;font-size:13px;flex:1}
.chevron{font-size:12px;color:#888}
.domain-body{padding:16px;border-top:1px solid #e5e7eb}
.add-domain-form{display:flex;gap:8px;margin-bottom:12px}
.add-domain-form input{flex:1;padding:8px 12px;border:1px solid #d1d5db;border-radius:8px;font-size:13px}
.empty-text{color:#888;font-size:13px;text-align:center;padding:20px}
.test-form{display:flex;gap:8px;margin-bottom:12px}
.test-form input{flex:1;padding:8px 12px;border:1px solid #d1d5db;border-radius:8px;font-size:13px}
.test-result{background:#1e1e2e;color:#a6e3a1;padding:16px;border-radius:8px;font-size:12px;overflow-x:auto;white-space:pre-wrap;word-break:break-all;max-height:400px;overflow-y:auto}
.toast{position:fixed;top:20px;right:20px;padding:12px 20px;border-radius:8px;font-size:13px;font-weight:500;z-index:1000;animation:fadeIn .2s}
.toast-success{background:#dcfce7;color:#166534;border:1px solid #bbf7d0}
.toast-error{background:#fee2e2;color:#991b1b;border:1px solid #fecaca}
@keyframes fadeIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}
`;

// --- React Components (SSR only) ---

function ServerFields({ label, config, fieldPrefix }: { label: string; config: ServerConfig; fieldPrefix: string }) {
  const serverType = label === "IMAP" ? "imap" : "smtp";
  const prefix = `${fieldPrefix}:${serverType}`;
  return (
    <div className="server-fields">
      <h3>{label}</h3>
      <div className="field-row">
        <label>Hostname</label>
        <input type="text" data-field={`${prefix}:hostname`} defaultValue={config.hostname} placeholder={label === "IMAP" ? "imap.example.com" : "smtp.example.com"} />
      </div>
      <div className="field-row">
        <label>Port</label>
        <input type="number" data-field={`${prefix}:port`} defaultValue={config.port} />
      </div>
      <div className="field-row">
        <label>Socket Type</label>
        <select data-field={`${prefix}:socketType`} defaultValue={config.socketType}>
          <option value="SSL">SSL</option>
          <option value="STARTTLS">STARTTLS</option>
          <option value="plain">plain</option>
        </select>
      </div>
      <div className="field-row">
        <label>Authentication</label>
        <select data-field={`${prefix}:authentication`} defaultValue={config.authentication}>
          <option value="password-cleartext">password-cleartext</option>
          <option value="password-encrypted">password-encrypted</option>
          <option value="OAuth2">OAuth2</option>
          <option value="NTLM">NTLM</option>
          <option value="GSSAPI">GSSAPI</option>
        </select>
      </div>
    </div>
  );
}

function DomainSection({ domain, config, expanded }: { domain: string; config: DomainConfig; expanded: boolean }) {
  return (
    <div className={`domain-card ${expanded ? "expanded" : ""}`}>
      <div className="domain-header" data-domain={domain}>
        <span className="domain-name">{domain}</span>
        <span className="domain-info">{config.imap.hostname} / {config.smtp.hostname}</span>
        <span className="chevron">{expanded ? "\u25B2" : "\u25BC"}</span>
      </div>
      {expanded && (
        <div className="domain-body">
          <div className="domain-form">
            <div className="field-row">
              <label>Display Name</label>
              <input type="text" data-field={`${domain}:displayName`} defaultValue={config.displayName} placeholder="My Mail Server" />
            </div>
            <div className="field-row">
              <label>Short Name</label>
              <input type="text" data-field={`${domain}:displayShortName`} defaultValue={config.displayShortName} placeholder="Mail" />
            </div>
            <ServerFields label="IMAP" config={config.imap} fieldPrefix={domain} />
            <ServerFields label="SMTP" config={config.smtp} fieldPrefix={domain} />
          </div>
          <button className="btn btn-danger" data-delete={domain}>Delete Domain</button>
        </div>
      )}
    </div>
  );
}

function Editor({ config }: { config: AppConfig }) {
  const domains = Object.entries(config.domains);

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Mail Autoconfig Editor</title>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        <div className="container">
          <header>
            <h1>Mail Autoconfig Editor</h1>
            <button className="btn btn-primary" id="save-btn">Save Configuration</button>
          </header>

          {/* Default config */}
          <section className="section">
            <h2>Default Configuration</h2>
            <div className="domain-form" id="default-form">
              <div className="field-row">
                <label>Display Name</label>
                <input type="text" data-field="default:displayName" defaultValue={config.default.displayName} placeholder="My Mail Server" />
              </div>
              <div className="field-row">
                <label>Short Name</label>
                <input type="text" data-field="default:displayShortName" defaultValue={config.default.displayShortName} placeholder="Mail" />
              </div>
              <ServerFields label="IMAP" config={config.default.imap} fieldPrefix="default" />
              <ServerFields label="SMTP" config={config.default.smtp} fieldPrefix="default" />
            </div>
          </section>

          {/* Domains */}
          <section className="section">
            <div className="section-header">
              <h2>Domains ({domains.length})</h2>
              <button className="btn btn-secondary" id="add-domain-btn">+ Add Domain</button>
            </div>
            <div id="add-domain-form" style={{ display: "none" }}>
              <div className="add-domain-form">
                <input type="text" id="new-domain-input" placeholder="example.com" />
                <button className="btn btn-primary" id="add-confirm-btn">Add</button>
                <button className="btn btn-secondary" id="add-cancel-btn">Cancel</button>
              </div>
            </div>
            <div className="domain-list" id="domains-list">
              {domains.length === 0 ? (
                <p className="empty-text">No domains configured. Add one to get started.</p>
              ) : (
                domains.map(([domain, cfg]) => (
                  <DomainSection key={domain} domain={domain} config={cfg} expanded={false} />
                ))
              )}
            </div>
          </section>

          {/* Test */}
          <section className="section">
            <h2>Test Configuration</h2>
            <div className="test-form">
              <input type="email" id="test-email" placeholder="user@example.com" />
              <button className="btn btn-primary" id="test-btn">Test Autoconfig</button>
            </div>
            <pre className="test-result" id="test-result" style={{ display: "none" }}></pre>
          </section>
        </div>

        <script dangerouslySetInnerHTML={{ __html: `window.__CONFIG__=${JSON.stringify(config)}` }} />
        <script type="module" src="/editor-client.js" />
      </body>
    </html>
  );
}

// --- SSR Entry Point ---

export async function renderEditor(config: AppConfig): Promise<Response> {
  const stream = await renderToReadableStream(<Editor config={config} />);
  return new Response(stream, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
