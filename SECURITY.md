# Security Policy

## Supported Versions

Security updates are provided for the latest minor release series:

| Version | Supported |
|---|---|
| `0.3.x` | Yes |
| `< 0.3` | No (please upgrade to the latest `0.3.x` release) |

## Reporting a Vulnerability

> **Please do NOT file a public GitHub issue or pull request for security vulnerabilities.**

If you discover a security vulnerability in WikiHub, report it privately using one of the following channels:

1. **GitHub Security Advisories (preferred):**
   [https://github.com/QuanBlue/wiki-hub/security/advisories/new](https://github.com/QuanBlue/wiki-hub/security/advisories/new)
2. **Direct email:**
   [quannguyenthanh558@gmail.com](mailto:quannguyenthanh558@gmail.com)

### What to Include

To help us reproduce and resolve the issue quickly, please include:

- Affected WikiHub version, image tag, or commit SHA
- Deployment method (Docker Compose, Kubernetes Helm chart, or local setup)
- Clear step-by-step reproduction instructions or a minimal proof of concept
- Expected impact and any suggested mitigation or patch (optional)

### Response Expectations

- **Acknowledgement:** We aim to acknowledge receipt of your report within **48 hours**.
- **Triage & updates:** We will confirm reproducibility, assess severity, and keep you updated as a fix is prepared.
- **Coordinated disclosure:** Please allow us a reasonable window to release a patched version before disclosing details publicly. Credit will be given in the release notes/advisory unless you prefer to remain anonymous.

## Built-in Security Posture

WikiHub is designed for self-hosted internal documentation with defense in depth:

- **Authentication & sessions:** Argon2id password hashing, rotating JWT refresh tokens, optional TOTP 2FA with recovery codes and email OTP fallback, and audited admin impersonation (blocked on live collaboration rooms).
- **Access control:** Role-based access control (RBAC) across Spaces and Pages with Effective Permissions inspection and continuous session/permission revalidation on WebSocket collaboration connections.
- **File uploads & content safety:** Strict MIME and magic-byte validation for uploads, `nh3`-based HTML/Markdown sanitization, and safe React-only Markdown rendering in team chat.
- **Network & SSRF protection:** DNS-pinned SSRF protection on outbound requests such as link previews and integrations, plus hardened SSE/upload controls.
