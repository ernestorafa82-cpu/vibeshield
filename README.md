# VibeShield by Velnea

**Technical Audits, Passive Deployment Hardening & Production Rescue for AI-Built Software**  
Live platform: **[https://vibeshield.vercel.app](https://vibeshield.vercel.app)** · Live Passive Scanner: **[https://vibeshield.vercel.app/scan](https://vibeshield.vercel.app/scan)**

VibeShield helps founders and engineering teams lock down applications built with **Next.js, Supabase, Firebase, Lovable, Bolt, Cursor, and Flutter** before real customer traffic hits production—closing exposed RLS policies, leaked client-bundle secrets, missing HTTP security headers, and missing CI regression gates through clean, reviewable Pull Requests.

---

## Core Capabilities

- **Live Passive Security Scanner (`/scan` & `POST /api/scan`)**
  - Non-intrusive, browser-equivalent `HTTPS GET` inspection of public deployments.
  - Audits HTTP security headers (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options` / `frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), accidentally published production `.js.map` source maps, client-bundle secret/service-role leaks (strictly redacted), exposed Supabase client endpoints, session cookie flags, and `/.well-known/security.txt`.
  - Hardened against SSRF and `TTL=0` DNS rebinding via socket-level IP validation (`node:https` + `createSafeSocketLookup`), IPv4/IPv6/NAT64/6to4/SIIT private-range blocking, stream-read timeouts, and bounded in-memory rate limiting.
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
NEXT_PUBLIC_SITE_URL=https://vibeshield.vercel.app
NEXT_PUBLIC_CONTACT_EMAIL=hola@velnea.es
NEXT_PUBLIC_BOOKING_URL=
NEXT_PUBLIC_EXPRESS_CHECKOUT_URL=
```

---

© 2026 VibeShield · Velnea (Madrid, EU).
