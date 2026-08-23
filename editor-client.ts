const config = window.__CONFIG__ as {
  domains: Record<string, any>;
  default: any;
};

let editingDomain: string | null = null;

function $(sel: string) { return document.querySelector(sel); }
function $$(sel: string) { return document.querySelectorAll(sel); }

function esc(s: string) {
  const el = document.createElement("span");
  el.textContent = s;
  return el.innerHTML;
}

function toast(type: "success" | "error", text: string) {
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function setField(fieldPath: string, value: string | number) {
  const parts = fieldPath.split(":");
  let target: any;
  if (parts[0] === "default") {
    target = config.default;
    parts.shift();
  } else {
    target = config.domains[parts[0]];
    parts.shift();
  }
  if (!target) return;
  if (parts.length === 1) {
    target[parts[0]] = value;
  } else if (parts.length === 2) {
    target[parts[0]][parts[1]] = value;
  }
}

function getField(fieldPath: string): any {
  const parts = fieldPath.split(":");
  let target: any;
  if (parts[0] === "default") {
    target = config.default;
    parts.shift();
  } else {
    target = config.domains[parts[0]];
    parts.shift();
  }
  if (!target) return undefined;
  if (parts.length === 1) return target[parts[0]];
  if (parts.length === 2) return target[parts[0]][parts[1]];
}

async function saveConfig() {
  try {
    const res = await fetch("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    });
    if (res.ok) toast("success", "Configuration saved");
    else {
      const err = await res.json();
      toast("error", err.error || "Save failed");
    }
  } catch { toast("error", "Network error"); }
}

async function testAutoconfig() {
  const input = $("#test-email") as HTMLInputElement;
  const result = $("#test-result") as HTMLPreElement;
  const btn = $("#test-btn") as HTMLButtonElement;
  if (!input?.value) return;

  btn.disabled = true;
  btn.textContent = "Testing...";
  result.style.display = "block";
  try {
    const res = await fetch(`/mail/config-v1.1.xml?emailaddress=${encodeURIComponent(input.value)}`);
    result.textContent = res.ok ? await res.text() : `Error: ${res.status} ${res.statusText}`;
  } catch { result.textContent = "Network error"; }
  btn.disabled = false;
  btn.textContent = "Test Autoconfig";
}

function renderDomains() {
  const domains = Object.entries(config.domains);
  const list = $("#domains-list")!;

  if (domains.length === 0) {
    list.innerHTML = '<p class="empty-text">No domains configured. Add one to get started.</p>';
    return;
  }

  list.innerHTML = domains.map(([domain, cfg]) => `
    <div class="domain-card ${editingDomain === domain ? "expanded" : ""}">
      <div class="domain-header" data-domain="${esc(domain)}">
        <span class="domain-name">${esc(domain)}</span>
        <span class="domain-info">${esc(cfg.imap.hostname)} / ${esc(cfg.smtp.hostname)}</span>
        <span class="chevron">${editingDomain === domain ? "\u25B2" : "\u25BC"}</span>
      </div>
      ${editingDomain === domain ? `
        <div class="domain-body">
          <div class="domain-form">
            <div class="field-row">
              <label>Display Name</label>
              <input type="text" data-field="${esc(domain)}:displayName" value="${esc(cfg.displayName)}" placeholder="My Mail Server" />
            </div>
            <div class="field-row">
              <label>Short Name</label>
              <input type="text" data-field="${esc(domain)}:displayShortName" value="${esc(cfg.displayShortName)}" placeholder="Mail" />
            </div>
            ${serverFieldsHTML(domain + ":imap", "IMAP", cfg.imap)}
            ${serverFieldsHTML(domain + ":smtp", "SMTP", cfg.smtp)}
          </div>
          <button class="btn btn-danger" data-delete="${esc(domain)}">Delete Domain</button>
        </div>
      ` : ""}
    </div>
  `).join("");

  // Update count
  const h2 = document.querySelector(".section-header h2");
  if (h2) h2.textContent = `Domains (${domains.length})`;

  bindDomainEvents();
}

function serverFieldsHTML(prefix: string, label: string, s: any) {
  return `
    <div class="server-fields">
      <h3>${label}</h3>
      <div class="field-row">
        <label>Hostname</label>
        <input type="text" data-field="${prefix}:hostname" value="${esc(s.hostname)}" placeholder="${label === "IMAP" ? "imap.example.com" : "smtp.example.com"}" />
      </div>
      <div class="field-row">
        <label>Port</label>
        <input type="number" data-field="${prefix}:port" value="${s.port}" />
      </div>
      <div class="field-row">
        <label>Socket Type</label>
        <select data-field="${prefix}:socketType">
          ${["SSL", "STARTTLS", "plain"].map(v => `<option value="${v}" ${s.socketType === v ? "selected" : ""}>${v}</option>`).join("")}
        </select>
      </div>
      <div class="field-row">
        <label>Authentication</label>
        <select data-field="${prefix}:authentication">
          ${["password-cleartext", "password-encrypted", "OAuth2", "NTLM", "GSSAPI"].map(v => `<option value="${v}" ${s.authentication === v ? "selected" : ""}>${v}</option>`).join("")}
        </select>
      </div>
    </div>
  `;
}

function bindDomainEvents() {
  // Domain headers (toggle)
  $$(".domain-header[data-domain]").forEach(el => {
    el.addEventListener("click", () => {
      const domain = (el as HTMLElement).dataset.domain!;
      editingDomain = editingDomain === domain ? null : domain;
      renderDomains();
    });
  });

  // Delete buttons
  $$("[data-delete]").forEach(el => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      const domain = (el as HTMLElement).dataset.delete!;
      delete config.domains[domain];
      editingDomain = null;
      renderDomains();
    });
  });

  // Field inputs for domains
  bindFieldInputs();
}

function bindFieldInputs() {
  $$("[data-field]").forEach(el => {
    el.addEventListener("input", (e) => {
      const target = e.target as HTMLInputElement | HTMLSelectElement;
      const field = (target as HTMLElement).dataset.field!;
      const value = target.type === "number" ? parseInt(target.value) || 0 : target.value;
      setField(field, value);
    });
  });
}

function bindEvents() {
  // Save button
  const saveBtn = $("#save-btn");
  if (saveBtn) saveBtn.addEventListener("click", saveConfig);

  // Test button
  const testBtn = $("#test-btn");
  if (testBtn) testBtn.addEventListener("click", testAutoconfig);

  // Add domain button
  const addBtn = $("#add-domain-btn");
  const addForm = $("#add-domain-form");
  const addInput = $("#new-domain-input") as HTMLInputElement;
  const addConfirm = $("#add-confirm-btn");
  const addCancel = $("#add-cancel-btn");

  if (addBtn && addForm) {
    addBtn.addEventListener("click", () => {
      (addForm as HTMLElement).style.display = "block";
      addInput?.focus();
    });
  }

  if (addConfirm) {
    addConfirm.addEventListener("click", doAddDomain);
  }

  if (addInput) {
    addInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") doAddDomain();
    });
  }

  if (addCancel && addForm) {
    addCancel.addEventListener("click", () => {
      (addForm as HTMLElement).style.display = "none";
      if (addInput) addInput.value = "";
    });
  }

  // Default config fields
  bindFieldInputs();

  // Domain events
  bindDomainEvents();
}

function doAddDomain() {
  const input = $("#new-domain-input") as HTMLInputElement;
  const addForm = $("#add-domain-form");
  const domain = input?.value?.trim();
  if (!domain || config.domains[domain]) {
    toast("error", "Invalid or duplicate domain");
    return;
  }
  config.domains[domain] = {
    displayName: "",
    displayShortName: "",
    imap: { hostname: "", port: 993, socketType: "SSL", authentication: "password-cleartext" },
    smtp: { hostname: "", port: 465, socketType: "SSL", authentication: "password-cleartext" },
  };
  editingDomain = domain;
  if (addForm) (addForm as HTMLElement).style.display = "none";
  if (input) input.value = "";
  renderDomains();
}

document.addEventListener("DOMContentLoaded", bindEvents);
