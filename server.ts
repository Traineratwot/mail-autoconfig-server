import { serve } from "bun";

// Конфигурация из ENV
const config = {
  port: parseInt(process.env.PORT || "3000"),
  displayName: process.env.DISPLAY_NAME || "Mail Server",
  displayShortName: process.env.DISPLAY_SHORT_NAME || "Mail",
  
  imap: {
    hostname: process.env.IMAP_HOST || "imap.timeweb.ru",
    port: parseInt(process.env.IMAP_PORT || "993"),
    socketType: process.env.IMAP_SOCKET_TYPE || "SSL", // SSL или STARTTLS
    authentication: process.env.IMAP_AUTH || "password-cleartext",
  },
  
  smtp: {
    hostname: process.env.SMTP_HOST || "smtp.timeweb.ru",
    port: parseInt(process.env.SMTP_PORT || "465"),
    socketType: process.env.SMTP_SOCKET_TYPE || "SSL", // SSL или STARTTLS
    authentication: process.env.SMTP_AUTH || "password-cleartext",
  },
};

// Валидация конфига при старте
console.log("📧 Mail Autoconfig Server Configuration:");
console.log(`   Port: ${config.port}`);
console.log(`   IMAP: ${config.imap.hostname}:${config.imap.port} (${config.imap.socketType})`);
console.log(`   SMTP: ${config.smtp.hostname}:${config.smtp.port} (${config.smtp.socketType})`);

// Шаблон для Thunderbird/Mozilla (autoconfig)
const generateAutoconfig = (email: string, domain: string) => {
  return `<?xml version="1.0" encoding="UTF-8"?>
<clientConfig version="1.1">
  <emailProvider id="${domain}">
    <domain>${domain}</domain>
    <displayName>${config.displayName}</displayName>
    <displayShortName>${config.displayShortName}</displayShortName>
    
    <incomingServer type="imap">
      <hostname>${config.imap.hostname}</hostname>
      <port>${config.imap.port}</port>
      <socketType>${config.imap.socketType}</socketType>
      <authentication>${config.imap.authentication}</authentication>
      <username>${email}</username>
    </incomingServer>
    
    <outgoingServer type="smtp">
      <hostname>${config.smtp.hostname}</hostname>
      <port>${config.smtp.port}</port>
      <socketType>${config.smtp.socketType}</socketType>
      <authentication>${config.smtp.authentication}</authentication>
      <username>${email}</username>
    </outgoingServer>
  </emailProvider>
</clientConfig>`;
};

// Шаблон для Outlook (autodiscover)
const generateAutodiscover = (email: string) => {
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
        <Server>${config.imap.hostname}</Server>
        <Port>${config.imap.port}</Port>
        <LoginName>${email}</LoginName>
        <SSL>${imapSSL ? "on" : "off"}</SSL>
        <SPA>off</SPA>
        <AuthRequired>on</AuthRequired>
      </Protocol>
      <Protocol>
        <Type>SMTP</Type>
        <Server>${config.smtp.hostname}</Server>
        <Port>${config.smtp.port}</Port>
        <LoginName>${email}</LoginName>
        <SSL>${smtpSSL ? "on" : "off"}</SSL>
        <SPA>off</SPA>
        <AuthRequired>on</AuthRequired>
      </Protocol>
    </Account>
  </Response>
</Autodiscover>`;
};

// Логирование запросов (опционально)
const shouldLog = process.env.LOG_REQUESTS === "true";

// Сервер
serve({
  port: config.port,
  
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (shouldLog) {
      console.log(`${new Date().toISOString()} ${req.method} ${path}`);
    }

    // CORS headers
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    // OPTIONS для CORS
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    // Thunderbird: /mail/config-v1.1.xml?emailaddress=user@domain.ru
    if (path.includes("/mail/config-v1.1.xml")) {
      const email = url.searchParams.get("emailaddress");
      if (!email) {
        return new Response("Email required", { status: 400 });
      }
      
      const domain = email.split("@")[1];
      if (!domain) {
        return new Response("Invalid email format", { status: 400 });
      }
      
      const xml = generateAutoconfig(email, domain);
      
      if (shouldLog) {
        console.log(`  ✓ Autoconfig generated for ${email}`);
      }
      
      return new Response(xml, {
        headers: {
          ...headers,
          "Content-Type": "application/xml; charset=utf-8",
        },
      });
    }

    // Outlook: /autodiscover/autodiscover.xml (POST)
    if (path.includes("/autodiscover/autodiscover.xml")) {
      if (req.method === "POST") {
        const body = await req.text();
        
        // Извлекаем email из XML-запроса
        const emailMatch = body.match(/<EMailAddress>([^<]+)<\/EMailAddress>/);
        const email = emailMatch ? emailMatch[1] : null;
        
        if (!email) {
          return new Response("Invalid request", { status: 400 });
        }
        
        const xml = generateAutodiscover(email);
        
        if (shouldLog) {
          console.log(`  ✓ Autodiscover generated for ${email}`);
        }
        
        return new Response(xml, {
          headers: {
            ...headers,
            "Content-Type": "application/xml; charset=utf-8",
          },
        });
      }
    }

    // Health check
    if (path === "/health" || path === "/") {
      return new Response(JSON.stringify({
        status: "ok",
        service: "mail-autoconfig",
        timestamp: new Date().toISOString(),
        config: {
          imap: `${config.imap.hostname}:${config.imap.port}`,
          smtp: `${config.smtp.hostname}:${config.smtp.port}`,
        }
      }), { 
        headers: {
          ...headers,
          "Content-Type": "application/json",
        }
      });
    }

    return new Response("Not Found", { status: 404, headers });
  },
});

console.log(`🚀 Mail autoconfig server running on port ${config.port}`);