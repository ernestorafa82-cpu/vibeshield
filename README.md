# VibeShield by Velnea

**Technical Audits, Passive Deployment Hardening & Production Rescue for AI-Built Software**  
Built by **Velnea** (`velnea.es`) · Live Passive Scanner route: **`/scan`** · Sample Rescue Dossier: **`/demo`**

VibeShield helps founders and engineering teams lock down applications built with **Next.js, Supabase, Firebase, Lovable, Bolt, Cursor, and Flutter** before real customer traffic hits production—closing exposed RLS policies, leaked client-bundle secrets, missing HTTP security headers, and missing CI regression gates through clean, reviewable Pull Requests.

---

## Core Capabilities

- **Live Passive Security Scanner (`/scan` & `POST /api/scan`)**
  - Non-intrusive, browser-equivalent `HTTPS GET` inspection of public deployments.
  - Audits HTTP security headers (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options` / `frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), accidentally published production `.js.map` source maps, client-bundle secret/service-role leaks (strictly redacted), exposed Supabase client endpoints, session cookie flags, and `/.well-known/security.txt`.
  - Hardened against SSRF and `TTL=0` DNS rebinding via socket-level IP validation (`node:https` + `createSafeSocketLookup`), IPv4/IPv6/NAT64/6to4/SIIT private-range blocking, stream-read timeouts, and bounded in-memory rate limiting.
  - **Quick-Fix Snippet Generator:** Automatically derives copy-paste hardening configurations (`next.config.ts`, `vercel.json`, and `nginx.conf`) directly from missing HTTP security headers and exposed production `.js.map` findings, while clearly bounding scope vs. deep repository remediation.
- **Interactive Sample Rescue Dossier (`/demo`)**
  - Before/after PostgreSQL Row-Level Security (RLS) trace simulation, SonarQube / Chrome DevTools LCP / Sentry telemetry, and verifiable PR diff inspection.
- **Modular Rescue Fee Schedule (`/#calculator`) & Express 24h Hardening Sprint**
  - Fixed-fee, deterministic scope calculator (ES / EN, EUR / USD) with 100% client code ownership.

---

## Tech Stack & Quality Gates

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9 (`strict`)
- **Styling & Graphics:** Tailwind CSS v4, custom Three.js WebGL refractive crystal stage, Framer Motion
- **Testing & Linting:** Vitest (`100` unit & integration tests across `10` suites), Testing Library, ESLint 9

```bash
npm install
npm run dev        # Local development server
npm run lint       # ESLint check
npm run typecheck  # Strict TypeScript check
npm test           # Full Vitest suite (100 tests)
npm run build      # Production Next.js build
```

## Environment Configuration

Copy `.env.example` to `.env.local` to customize deployment URLs or checkout links:

```env
NEXT_PUBLIC_SITE_URL=
NEXT_PUBLIC_CONTACT_EMAIL=hola@velnea.es
NEXT_PUBLIC_BOOKING_URL=
NEXT_PUBLIC_EXPRESS_CHECKOUT_URL=
NEXT_PUBLIC_AUDIT_CHECKOUT_URL=
```

- `NEXT_PUBLIC_SITE_URL` is optional. When left empty, client-side shareable links and `mailto:` audit URLs resolve dynamically from the active deployment `window.location.origin` (preserving custom domains or Vercel preview origins) and fall back to `https://velnea.es` during SSR/metadata generation.
- `NEXT_PUBLIC_EXPRESS_CHECKOUT_URL` enables the primary **$500 Express 24h Hardening Sprint** checkout CTA, while `NEXT_PUBLIC_AUDIT_CHECKOUT_URL` enables the secondary **$149 Deep Repo Audit** checkout CTA. All URL variables are sanitized to `http:` / `https:` only.

---

© 2026 VibeShield · Velnea (Madrid, EU).
