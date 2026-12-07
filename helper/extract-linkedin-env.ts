/**
 * Extract LINKEDIN_COOKIE and LINKEDIN_CSRF_TOKEN from a browser "Copy as cURL (bash)" command.
 *
 * Usage:
 *   bun run helper/extract-linkedin-env.ts < curl.txt
 *   bun run helper/extract-linkedin-env.ts curl.txt
 *   xclip -o -selection clipboard | bun run helper/extract-linkedin-env.ts
 */

function tokenizeShell(input: string): string[] {
  // Collapse bash line continuations (`\` followed by newline)
  const normalized = input.replace(/\\\r?\n/g, " ");
  const tokens: string[] = [];
  let current = "";
  let inToken = false;
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i]!;

    if (/\s/.test(ch)) {
      if (inToken) {
        tokens.push(current);
        current = "";
        inToken = false;
      }
      i++;
      continue;
    }

    inToken = true;

    // Handle $'...' ANSI-C quoting
    if (ch === "$" && normalized[i + 1] === "'") {
      i += 2;
      while (i < normalized.length && normalized[i] !== "'") {
        if (normalized[i] === "\\" && i + 1 < normalized.length) {
          i++;
          const esc = normalized[i]!;
          current += esc === "n" ? "\n" : esc === "t" ? "\t" : esc;
        } else {
          current += normalized[i]!;
        }
        i++;
      }
      i++; // skip closing '
      continue;
    }

    // Handle '...' single-quoted string
    if (ch === "'") {
      i++;
      while (i < normalized.length && normalized[i] !== "'") {
        current += normalized[i]!;
        i++;
      }
      i++; // skip closing '
      continue;
    }

    // Handle "..." double-quoted string
    if (ch === '"') {
      i++;
      while (i < normalized.length && normalized[i] !== '"') {
        if (normalized[i] === "\\" && i + 1 < normalized.length) {
          i++;
          current += normalized[i]!;
        } else {
          current += normalized[i]!;
        }
        i++;
      }
      i++; // skip closing "
      continue;
    }

    // Handle unquoted backslash escape
    if (ch === "\\" && i + 1 < normalized.length) {
      i++;
      current += normalized[i]!;
      i++;
      continue;
    }

    current += ch;
    i++;
  }

  if (inToken) {
    tokens.push(current);
  }

  return tokens;
}

function extractFromCurl(curlText: string) {
  const tokens = tokenizeShell(curlText);
  let cookie = "";
  let csrfToken = "";

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const next = tokens[i + 1];

    if ((token === "-H" || token === "--header") && next !== undefined) {
      const colonIdx = next.indexOf(":");
      if (colonIdx !== -1) {
        const name = next.slice(0, colonIdx).trim().toLowerCase();
        const value = next.slice(colonIdx + 1).trim();
        if (name === "cookie") cookie = value;
        if (name === "csrf-token") csrfToken = value;
      }
      i++;
      continue;
    }

    if ((token === "-b" || token === "--cookie") && next !== undefined) {
      cookie = next.trim();
      i++;
      continue;
    }
  }

  // Fallback: derive csrf-token from JSESSIONID cookie if header wasn't present
  if (!csrfToken && cookie) {
    const match = cookie.match(/(?:^|;\s*)JSESSIONID="?([^";]+)"?/);
    if (match?.[1]) {
      csrfToken = match[1];
    }
  }

  return { cookie, csrfToken };
}

const filePath = process.argv[2];
const input = filePath
  ? await Bun.file(filePath).text()
  : await Bun.stdin.text();

if (!input.trim()) {
  console.error(
    "No input provided. Pass a file path or pipe a 'Copy as cURL (bash)' command via stdin.",
  );
  process.exit(1);
}

const { cookie, csrfToken } = extractFromCurl(input);

if (!cookie || !csrfToken) {
  console.error("Failed to extract both values from cURL input:", {
    foundCookie: Boolean(cookie),
    foundCsrfToken: Boolean(csrfToken),
  });
  process.exit(1);
}

console.log("=== GitHub Actions Secrets (paste raw values, NO outer quotes) ===");
console.log(`LINKEDIN_CSRF_TOKEN:\n${csrfToken}\n`);
console.log(`LINKEDIN_COOKIE:\n${cookie}\n`);

console.log("=== .env format ===");
const escapedCookie = cookie.replace(/'/g, "'\\''");
console.log(`LINKEDIN_COOKIE='${escapedCookie}'`);
console.log(`LINKEDIN_CSRF_TOKEN='${csrfToken}'`);
