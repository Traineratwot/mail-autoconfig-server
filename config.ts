import * as v from "valibot";
import { readFileSync, writeFileSync, watch } from "fs";
import { join } from "path";

// --- Valibot схемы ---

const ServerConfigSchema = v.object({
  hostname: v.pipe(v.string(), v.nonEmpty(), v.trim()),
  port: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(65535)),
  socketType: v.picklist(["SSL", "STARTTLS", "plain"]),
  authentication: v.picklist(["password-cleartext", "password-encrypted", "OAuth2", "NTLM", "GSSAPI"]),
});

const DomainConfigSchema = v.object({
  displayName: v.pipe(v.string(), v.nonEmpty(), v.trim()),
  displayShortName: v.pipe(v.string(), v.nonEmpty(), v.trim()),
  imap: ServerConfigSchema,
  smtp: ServerConfigSchema,
});

const AppConfigSchema = v.object({
  domains: v.record(v.string(), DomainConfigSchema),
  default: DomainConfigSchema,
});

const EmailSchema = v.pipe(v.string(), v.trim(), v.toLowerCase(), v.email());

// --- Types ---

export type ServerConfig = v.InferOutput<typeof ServerConfigSchema>;
export type DomainConfig = v.InferOutput<typeof DomainConfigSchema>;
export type AppConfig = v.InferOutput<typeof AppConfigSchema>;

// --- State ---

let currentConfig: AppConfig | null = null;
const CONFIG_PATH = join(process.cwd(), "domains.json");

// --- Functions ---

function loadConfigFromEnv(): AppConfig {
  const imapHost = process.env.IMAP_HOST || "imap.example.com";
  const imapPort = parseInt(process.env.IMAP_PORT || "993");
  const imapSocket = (process.env.IMAP_SOCKET_TYPE || "SSL") as ServerConfig["socketType"];
  const imapAuth = (process.env.IMAP_AUTH || "password-cleartext") as ServerConfig["authentication"];
  const smtpHost = process.env.SMTP_HOST || "smtp.example.com";
  const smtpPort = parseInt(process.env.SMTP_PORT || "465");
  const smtpSocket = (process.env.SMTP_SOCKET_TYPE || "SSL") as ServerConfig["socketType"];
  const smtpAuth = (process.env.SMTP_AUTH || "password-cleartext") as ServerConfig["authentication"];
  const displayName = process.env.DISPLAY_NAME || "Mail Server";
  const displayShortName = process.env.DISPLAY_SHORT_NAME || "Mail";

  const cfg: ServerConfig = {
    hostname: imapHost,
    port: imapPort,
    socketType: imapSocket,
    authentication: imapAuth,
  };

  const smtpCfg: ServerConfig = {
    hostname: smtpHost,
    port: smtpPort,
    socketType: smtpSocket,
    authentication: smtpAuth,
  };

  const domainCfg: DomainConfig = {
    displayName,
    displayShortName,
    imap: cfg,
    smtp: smtpCfg,
  };

  return {
    domains: {},
    default: domainCfg,
  };
}

export function loadConfig(): AppConfig {
  try {
    const raw = readFileSync(CONFIG_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    const result = v.safeParse(AppConfigSchema, parsed);
    if (result.success) {
      currentConfig = result.output;
      console.log(`[config] Loaded ${Object.keys(result.output.domains).length} domain(s) from domains.json`);
      return currentConfig;
    }
    console.error("[config] Validation failed:", v.flatten(result.issues));
  } catch {
    // file doesn't exist or invalid JSON
  }

  if (!currentConfig) {
    currentConfig = loadConfigFromEnv();
    console.log("[config] Using ENV-based configuration");
  }
  return currentConfig;
}

export function saveConfig(config: AppConfig): { success: boolean; error?: string } {
  const result = v.safeParse(AppConfigSchema, config);
  if (!result.success) {
    return { success: false, error: JSON.stringify(v.flatten(result.issues)) };
  }
  try {
    writeFileSync(CONFIG_PATH, JSON.stringify(result.output, null, 2), "utf-8");
    currentConfig = result.output;
    return { success: true };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}

export function getDomainConfig(email: string): DomainConfig {
  const emailResult = v.safeParse(EmailSchema, email);
  if (!emailResult.success) {
    return getConfig().default;
  }
  const domain = emailResult.output.split("@")[1];
  const config = getConfig();
  return config.domains[domain] || config.default;
}

export function getConfig(): AppConfig {
  if (!currentConfig) {
    return loadConfig();
  }
  return currentConfig;
}

export function watchConfig(): void {
  try {
    watch(CONFIG_PATH, { persistent: false }, () => {
      console.log("[config] domains.json changed, reloading...");
      loadConfig();
    });
  } catch {
    // file doesn't exist yet, skip watching
  }
}
