# Security Policy

## Supported versions

The `main` branch and the current deployment of the live demo are supported. Older commits are not.

## Reporting a vulnerability

Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/hearty22/chess-coach/security/advisories/new) or by email at facundoescalante.dev@gmail.com. Do not open a public issue.

Include:

- What is affected (endpoint, package or screen).
- Steps to reproduce, or a proof of concept.
- The impact you see (data exposure, account takeover, denial of service...).
- The environment (commit, browser or Node version).

I will confirm receipt within 72 hours and keep you posted until the fix is published.

## Scope notes

- Coach API keys are kept in memory only on the client and are never written to IndexedDB or localStorage. Server logs redact the coach key, authorization, cookie and CSRF headers. Key leaks are in scope.
- The hosted demo at https://chess-coach-web-dun.vercel.app is in scope.
- Vulnerabilities in upstream projects (Fastify, React, chessops, Stockfish) should be reported to those projects; tell me if Chess Coach needs a workaround.
- Findings that require a compromised browser, physical access or a user pasting attacker content into devtools are usually out of scope.
