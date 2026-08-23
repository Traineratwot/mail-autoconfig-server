import type { DomainConfig } from "./config";

export function generateAutoconfigXml(email: string, domain: string, config: DomainConfig): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<clientConfig version="1.1">
  <emailProvider id="${escapeXml(domain)}">
    <domain>${escapeXml(domain)}</domain>
    <displayName>${escapeXml(config.displayName)}</displayName>
    <displayShortName>${escapeXml(config.displayShortName)}</displayShortName>
    <incomingServer type="imap">
      <hostname>${escapeXml(config.imap.hostname)}</hostname>
      <port>${config.imap.port}</port>
      <socketType>${config.imap.socketType}</socketType>
      <username>${escapeXml(email)}</username>
      <authentication>${config.imap.authentication}</authentication>
    </incomingServer>
    <outgoingServer type="smtp">
      <hostname>${escapeXml(config.smtp.hostname)}</hostname>
      <port>${config.smtp.port}</port>
      <socketType>${config.smtp.socketType}</socketType>
      <username>${escapeXml(email)}</username>
      <authentication>${config.smtp.authentication}</authentication>
    </outgoingServer>
  </emailProvider>
</clientConfig>`;
}

export function generateAutodiscoverXml(email: string, config: DomainConfig): string {
  const imapSSL = config.imap.socketType === "SSL" || config.imap.port === 993;
  const smtpSSL = config.smtp.socketType === "SSL" || config.smtp.port === 465;

  return `<?xml version="1.0" encoding="utf-8"?>
<Autodiscover xmlns="http://schemas.microsoft.com/exchange/autodiscover/responseschema/2006">
  <Response xmlns="http://schemas.microsoft.com/exchange/autodiscover/outlook/responseschema/2006a">
    <Account>
      <AccountType>email</AccountType>
      <Action>settings</Action>
      <Protocol>
        <Type>IMAP</Type>
        <Server>${escapeXml(config.imap.hostname)}</Server>
        <Port>${config.imap.port}</Port>
        <LoginName>${escapeXml(email)}</LoginName>
        <SSL>${imapSSL ? "on" : "off"}</SSL>
        <SPA>off</SPA>
        <AuthRequired>on</AuthRequired>
      </Protocol>
      <Protocol>
        <Type>SMTP</Type>
        <Server>${escapeXml(config.smtp.hostname)}</Server>
        <Port>${config.smtp.port}</Port>
        <LoginName>${escapeXml(email)}</LoginName>
        <SSL>${smtpSSL ? "on" : "off"}</SSL>
        <SPA>off</SPA>
        <AuthRequired>on</AuthRequired>
      </Protocol>
    </Account>
  </Response>
</Autodiscover>`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
