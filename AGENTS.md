# AGENTS.md — Reglas de Arquitectura y Calidad (`vibeshield`)

## 1. Propósito y Stack
- **Producto:** VibeShield by Velnea (`velnea.es` / despliegue Vercel configurado por el usuario) — estudio técnico bilingüe (ES/EN) de auditoría pasiva, seguridad y estabilización de aplicaciones web y móviles generadas con IA.
- **Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9 (`strict: true`), Tailwind CSS v4, Three.js (`HeroCanvasScene`), Framer Motion y Vitest + Testing Library.

## 2. Fronteras de Arquitectura (Invariantes Obligatorios)
1. **Separación estricta Servidor vs. Cliente:**
   - `src/lib/scanner.ts` y `src/lib/rate-limit.ts` son exclusivos de servidor (`node:dns/promises`, `node:https`, `node:net`). **Prohibido** importarlos desde componentes `'use client'`.
   - Los helpers compartibles con cliente para informes de escaneo viven en `src/components/scan/scan-report.ts` y consumen tipos puros de `src/types/vibeshield.ts`.
   - Todo componente cliente que invoque `useSearchParams()` debe renderizarse dentro de un límite `<Suspense>` para no romper la generación estática de `next build`.
2. **Seguridad Anti-SSRF y Cero Intrusión (`/api/scan`):**
   - El escáner realiza **únicamente** peticiones `HTTP GET` pasivas públicas sobre `https:` en puerto `443`.
   - Toda conexión de red en Node debe pasar por `createSafeSocketLookup` (`src/lib/scanner.ts`) validando todos los registros DNS con `isPrivateOrReservedIp` en el momento exacto de abrir el socket TCP (anti-DNS rebinding) y conservando TLS SNI (`servername`).
   - Ningún secreto o cookie observado en bundles públicos puede devolverse sin enmascarar mediante `redactSecret()` (y en `Set-Cookie` solo se reportan nombres de cookie, jamás valores).
3. **Cero Secretos y Configuración Sanitizada:**
   - Prohibido commitear archivos `.env` o `.env.*` (excepto `.env.example` con valores públicos/placeholders).
   - Toda URL externa leída de entorno (`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_BOOKING_URL`, `NEXT_PUBLIC_EXPRESS_CHECKOUT_URL`, `NEXT_PUBLIC_AUDIT_CHECKOUT_URL`) y correo (`NEXT_PUBLIC_CONTACT_EMAIL`) debe pasar por los sanitizadores de `src/lib/config.ts`.
4. **Paridad Bilingüe y Accesibilidad WCAG 2.2 AA:**
   - `src/data/i18n/es.ts` y `src/data/i18n/en.ts` deben mantener paridad recursiva exacta de claves y cero cadenas vacías (verificado automáticamente por `src/data/__tests__/data-integrity.test.ts`).
   - En rutas secundarias sobre lienzo claro (`/demo`, `/scan`), `Navbar` debe forzar siempre la píldora flotante oscura (`showFloatingPill`) y mantener ratios de contraste `>= 4.5:1`.

## 3. Flujo Git y Puerta de Verificación
- **Ramas protegidas:** Nunca hacer `git push` directo a `main`. Todo cambio entra por rama dedicada (`feat/*`, `fix/*`, `chore/*`) y Pull Request.
- **Comandos obligatorios antes de abrir o fusionar un PR:**
  ```bash
  npm run lint
  npm run typecheck
  npm test
  npm run build
  ```
