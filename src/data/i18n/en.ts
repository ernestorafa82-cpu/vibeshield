import type { Dictionary } from '@/types/vibeshield';

export const enDictionary: Dictionary = {
  meta: {
    homeTitle: 'VibeShield — Technical Audits & Production Rescue for AI-Built Software',
    homeDescription:
      'We audit your repository in 48 hours and stabilize Lovable, Cursor, and Bolt apps within one week with real security, regression tests, and fixed fees.',
    demoTitle: 'Sample Technical Dossier: PulseCRM — VibeShield',
    demoDescription:
      'Inspect a real sample rescue dossier: before/after RLS security, SonarQube/LCP/Sentry telemetry, and the first verified Pull Request.',
    scanTitle: 'Live Passive Security Scanner · 10s Web Audit — VibeShield',
    scanDescription:
      'Free passive inspection of HTTP security headers, leaked production source maps, client-bundle secret exposure, and deployment hygiene for AI-built apps.',
  },
  nav: {
    howItWorks: 'Method',
    calculator: 'Fee Schedule',
    demoXray: 'Sample Dossier',
    liveScanner: 'Live Scanner',
    diagnosticCta: '48h Diagnostic',
    demoBreadcrumbRoot: 'VibeShield',
    demoBreadcrumbSection: 'dossier',
    demoCaseName: 'PulseCRM',
    loadModulesCta: 'Load in fee schedule',
    switchLanguageLabel: 'Language switcher',
  },
  hero: {
    badge: 'VIBESHIELD · AUDIT & RESCUE · WEB & FLUTTER',
    title: 'Your AI app, ready to charge.',
    subtitle:
      'We audit your repository in 48 hours and within one week close data leaks, wire regression tests, and hand back maintainable production code.',
    primaryCta: '48h Diagnostic — $590',
    secondaryCta: 'Read sample dossier',
    scanCta: 'Free 10s Live URL Audit',
    pipelineCard: {
      title: 'Architecture inspection',
      branch: 'main',
      statusLabel: 'VERIFIED',
      checks: [
        {
          id: 'auth-rls',
          label: 'RLS policies & JWT auth',
          detail: 'Tenant isolation verified with HTTP 403',
        },
        {
          id: 'sonarqube-gate',
          label: 'Static analysis & CVEs',
          detail: '0 critical findings · duplication under 3%',
        },
        {
          id: 'anti-regression',
          label: 'Automated regression suite',
          detail: '48 checks across billing, auth, and API',
        },
        {
          id: 'agents-guardrails',
          label: 'Repo boundaries (AGENTS.md)',
          detail: 'Explicit rules so AI tools stop breaking main',
        },
      ],
    },
  },
  problemSolution: {
    sectionTitle: 'What we find when opening prompt-built repositories',
    sectionSubtitle:
      'Shipping a prototype now takes a weekend. The cracks appear the moment paying users arrive—or when the next prompt breaks yesterday’s checkout flow.',
    problem: {
      badge: 'COMMON FINDINGS',
      title: 'Four failures that show up in almost every audit',
      statHighlight: 'We inspect live code on staging, not slide decks.',
      description:
        'The UI looks sharp in a sales call, while the data layer and deployment setup stay wide open underneath.',
      bullets: [
        'Supabase tables or Firestore rules readable without authentication because RLS was never enabled.',
        'Private API keys or billing checks accidentally shipped inside the client bundle.',
        'Zero automated tests: every production deploy is a guess.',
        'Circular dependencies and duplicated modules causing Cursor or Lovable to break old screens when adding new ones.',
      ],
    },
    solution: {
      badge: 'VIBESHIELD INTERVENTION',
      title: 'How we stabilize your codebase without throwing it away',
      description:
        'We work inside your Git repository through small, reviewable Pull Requests with measurable checks.',
      pillars: [
        {
          key: 'agents-md',
          title: 'Repo-level rules (AGENTS.md)',
          detail:
            'Explicit contracts, data boundaries, and conventions so future prompts respect your architecture.',
        },
        {
          key: 'ci-gate',
          title: 'Automated checks on every merge',
          detail:
            'GitHub Actions running strict typecheck, lint, secret scanning, and a Quality Gate before release.',
        },
        {
          key: 'anti-regression',
          title: 'Tests around what costs money',
          detail:
            'Reproducible coverage on RLS permissions, payments, auth flows, and core endpoints.',
        },
        {
          key: 'clean-prs',
          title: 'Delivered directly in your Git',
          detail:
            'Readable diffs, before/after telemetry, and 100% client code ownership from day one.',
        },
      ],
    },
  },
  journey: {
    sectionTitle: 'Three phases with fixed fees before we start',
    sectionSubtitle:
      'We measure the actual state of your repository in 48 hours. If you proceed with the rescue, 100% of the diagnostic fee is credited.',
    steps: [
      {
        stepNumber: '01',
        title: 'Technical diagnostic',
        priceRange: '$590',
        duration: '48 hours',
        description:
          'Interactive audit dossier with prioritized risks, an honest rescue-vs-rebuild verdict, and your first real Pull Request deployed to a preview URL.',
        highlight: '100% credited toward any rescue package',
      },
      {
        stepNumber: '02',
        title: 'Rescue & stabilization',
        priceRange: '$2,500 – $6,000',
        duration: '7–10 days',
        description:
          'Database and auth hardening, modular cleanup of blocking debt, regression test suite, CI/Sentry setup, and a production-readiness dossier for investors or enterprise buyers.',
        highlight: 'Fixed fee per selected module',
      },
      {
        stepNumber: '03',
        title: 'Ongoing oversight',
        priceRange: '$600 – $1,200/mo',
        duration: 'Monthly',
        description:
          'Regular review of AI-assisted Pull Requests from your team, Sentry alert triage, and maintenance of CI rules and dependencies.',
        highlight: 'Optional · Cancel anytime',
      },
    ],
  },
  calculator: {
    sectionTitle: 'Modular fee schedule',
    sectionSubtitle:
      'Select the exact modules your repository needs to calculate a fixed fee and realistic timeline.',
    stackLabel: 'Stack',
    stacks: {
      web: {
        label: 'Web (Next.js / React / Supabase)',
        hint: 'Web apps built with Lovable, Bolt, v0, or Cursor',
      },
      mobile: {
        label: 'Mobile (Flutter / Firebase)',
        hint: 'iOS and Android apps with unstable state or builds',
      },
      both: {
        label: 'Hybrid (Web + Flutter)',
        hint: 'Multi-platform product sharing one backend',
      },
    },
    modules: {
      auth_rls: {
        title: 'Auth security & DB policies (RLS / Firestore)',
        description:
          'Lock down anonymous reads, enforce tenant-level database isolation, rotate leaked keys out of the client, and validate JWTs server-side.',
        deliverables: [
          'SQL RLS migrations or Firestore Rules with denial tests',
          'Strict server-side session and role validation',
          'Leaked secret removal and CI secret scanning',
        ],
      },
      anti_regression_ci: {
        title: 'Regression tests, CI & repo rules',
        description:
          'Automated coverage on critical flows, GitHub Actions gates, and a tailored AGENTS.md so future prompts stop breaking production.',
        deliverables: [
          'Integration and regression tests on core journeys',
          'GitHub Actions workflow with typecheck, lint, and Quality Gate',
          'Tailored AGENTS.md architecture boundary file',
        ],
      },
      eaa_compliance: {
        title: 'European EAA / WCAG 2.2 AA',
        description:
          'Real source-code remediation to meet the European Accessibility Act and EN 301 549 for EU-facing SaaS and e-commerce.',
        deliverables: [
          'Semantic HTML, contrast, and full keyboard navigation',
          'ARIA patterns on forms, tabs, and dialogs',
          'Technical conformance report ready for buyers',
        ],
      },
      flutter_mobile: {
        title: 'Mobile stabilization (Flutter / Android)',
        description:
          'State architecture cleanup, secure token storage, crash fixes, and deterministic Android/iOS build verification.',
        deliverables: [
          'Strict static analysis and widget tests on key flows',
          'Mobile session, permission, and performance audit',
          'Reliable Android / iOS release pipeline',
        ],
      },
      perf_sentry: {
        title: 'LCP performance, memory & Sentry',
        description:
          'Live Chrome DevTools profiling, memory leak and slow-query fixes, and clean production error alerting in Sentry.',
        deliverables: [
          'Initial load (LCP) and bundle size optimization',
          'Memory leak and runtime console error fixes',
          'Sentry alerts configured with readable source maps',
        ],
      },
    },
    diagnosticAddon: {
      title: 'Include 48h technical diagnostic',
      subtitle:
        'Full repository dossier + your first Pull Request on a preview URL before starting the rescue. 100% credited toward rescue modules.',
      badge: '100% credited',
    },
    summary: {
      heading: 'Proposal summary',
      modulesCountLabel: 'Selected modules',
      stackSummaryLabel: 'Stack',
      subtotalLabel: 'Modules subtotal',
      diagnosticFeeLabel: '48h Diagnostic',
      diagnosticCreditLabel: 'Diagnostic credit (−100%)',
      totalLabel: 'Fixed fee',
      timelineLabel: 'Estimated timeline',
      daysUnit: 'days',
      requestCta: 'Prepare fixed proposal',
      resetCta: 'Reset selection',
      emptyWarning:
        'Select at least one module or the 48h Diagnostic to prepare a proposal.',
      diagnosticOnlyBadge: '48h Diagnostic only',
    },
  },
  modal: {
    title: 'Prepare technical request',
    subtitle:
      'Add your details to personalize the brief. Copy it to your clipboard or open it directly in your email client.',
    closeLabel: 'Close dialog',
    fields: {
      nameLabel: 'Your name',
      namePlaceholder: 'e.g. Laura Martinez',
      emailLabel: 'Contact email',
      emailPlaceholder: 'laura@company.com',
      repoLabel: 'Repository or staging URL (optional)',
      repoPlaceholder: 'https://github.com/your-org/your-app',
      notesLabel: 'Technical context (optional)',
      notesPlaceholder:
        'Briefly share what is breaking or your target launch date...',
    },
    summaryHeading: 'Proposal breakdown',
    copyButton: 'Copy summary',
    copiedFeedback: 'Summary copied to clipboard',
    copyErrorFeedback:
      'Clipboard access unavailable. Select and copy the summary text manually.',
    mailtoButton: 'Send via email',
    bookingButton: 'Book 15-min call',
    mailtoSubjectPrefix: '[VibeShield] Technical proposal',
    footerNote:
      'This site sends zero data to third-party servers; you control when and how you contact us.',
  },
  guaranteesFaq: {
    guaranteesTitle: 'Working terms',
    guarantees: [
      {
        id: 'honesty',
        title: 'Straight answer in 48 hours',
        description:
          'If your data model is fundamentally broken and rebuilding the backend is cheaper, we tell you in the diagnostic before quoting a single dollar more.',
      },
      {
        id: 'ownership',
        title: '100% client-owned code',
        description:
          'Every fix lands via Pull Requests in your GitHub repository. Zero proprietary runtime dependencies and zero lock-in to VibeShield.',
      },
      {
        id: 'fixed-price',
        title: 'Fixed fee per deliverable',
        description:
          'Each module has a published fee, written scope, and objective exit criteria: clean build, green tests, and passing Quality Gate.',
      },
    ],
    faqTitle: 'Frequently asked questions',
    faqSubtitle:
      'Direct answers on timelines, confidentiality, and how we work inside your repository.',
    faqs: [
      {
        id: 'faq-after-rescue',
        question: 'Can we keep using Cursor or Lovable afterward?',
        answer:
          'Yes. We leave an AGENTS.md file tailored to your architecture plus CI checks that block any future change that breaks tests or security policies.',
      },
      {
        id: 'faq-diagnostic-credit',
        question: 'How does the 48h Diagnostic credit work?',
        answer:
          'You pay $590 for the audit, interactive dossier, and first preview PR. If you book a rescue within 30 days, the full $590 is deducted from your invoice.',
      },
      {
        id: 'faq-nda',
        question: 'Do you sign an NDA and how do you access the repo?',
        answer:
          'We sign a mutual NDA before viewing a single line of code. During the diagnostic we use temporary read-only access, and during rescue we work on a dedicated branch without production credentials.',
      },
      {
        id: 'faq-flutter',
        question: 'Do you also rescue Flutter mobile applications?',
        answer:
          'Yes. We audit state management, secure token storage, Firebase rules, runtime crashes, and Android/iOS release builds.',
      },
      {
        id: 'faq-eaa',
        question: 'Does the EAA module replace accessibility overlay widgets?',
        answer:
          'Single-line JavaScript overlays do not satisfy the European Accessibility Act or EN 301 549. We remediate semantic HTML, keyboard focus, color contrast, and ARIA directly in source code.',
      },
    ],
  },
  footer: {
    tagline:
      'VibeShield by Velnea — Technical studio for software audits, security hardening, and codebase rescue.',
    rights: '© 2026 VibeShield · Velnea. All rights reserved.',
    noDatabaseNote:
      'Zero tracking cookies and zero databases storing your queries.',
    links: {
      home: 'Home',
      demo: 'Sample Dossier',
      scan: 'Live Scanner',
      calculator: 'Fee Schedule',
      contact: 'Contact',
    },
  },
  scan: {
    eyebrow: 'REAL-TIME PASSIVE INSPECTION · 100% NON-INTRUSIVE',
    title: 'Public security radiography of your deployment in 10 seconds.',
    subtitle:
      'Paste the public URL of your web app (Next.js, Vercel, Lovable, Bolt, or Supabase) to verify HTTP security headers, leaked production source maps, exposed client-bundle keys, and session cookie hygiene.',
    inputLabel: 'Public URL to inspect (HTTPS)',
    inputPlaceholder: 'https://your-app.vercel.app',
    submitButton: 'Run passive scan',
    scanningButton: 'Inspecting deployment...',
    legalNote:
      'Performs standard public HTTP GET requests identical to a normal browser visit. Zero intrusive probing and zero server-side data retention.',
    loadingSteps: [
      'Resolving public DNS and verifying network isolation...',
      'Inspecting HTTP headers, HSTS, CSP, and session cookie attributes...',
      'Scanning public JS bundles, production source maps (.js.map), and leaked keys...',
    ],
    scoreCard: {
      heading: 'Public hardening score',
      scoreLabel: 'Score',
      gradeLabel: 'Grade',
      finalUrlLabel: 'Final inspected URL',
      statusLabel: 'HTTP status',
      redirectsLabel: 'Redirects',
      bundlesLabel: 'JS bundles scanned',
      durationLabel: 'Scan duration',
    },
    severities: {
      critical: 'Critical',
      high: 'High',
      medium: 'Medium',
      low: 'Low',
      pass: 'Pass',
    },
    categories: {
      headers: 'HTTP Headers',
      source_maps: 'Source Maps',
      secrets: 'Secrets & Keys',
      cookies: 'Session Cookies',
      security_txt: 'security.txt',
    },
    findingsSection: {
      heading: 'Verified technical findings',
      filterAllLabel: 'All',
      evidenceLabel: 'Observed evidence',
      recommendationLabel: 'Recommended remediation',
      noEvidenceLabel: 'No exposure detected',
      emptyFilterLabel: 'No findings match this severity.',
    },
    headersSection: {
      heading: 'HTTP security header matrix',
      presentLabel: 'Present',
      missingLabel: 'Missing',
    },
    expressSprint: {
      badge: 'FAST-TRACK REMEDIATION · FLAT FIXED FEE',
      title: 'Express 24h Hardening Sprint — We close every finding above in 24 hours',
      priceBadge: '$500 USD / 480 €',
      subtitle:
        'We ship a clean, reviewable Pull Request to your repository locking down CSP/HSTS headers, stripping leaked production source maps, rotating exposed client keys, and adding automated security checks.',
      guarantees: [
        'Reviewable Pull Request delivered within 24 business hours',
        '100% money-back guarantee if our PR fails your build or agreed security gates',
        '100% your code under mutual NDA · Zero monthly fees or proprietary lock-in',
      ],
      checkoutCta: 'Book Express 24h Sprint — $500',
      auditCheckoutCta: 'Deep Repo Audit — $149',
      emailCta: 'Request 24h Sprint ($500 / 480 €) with this report',
      copySummaryCta: 'Copy technical report',
      copiedSummaryFeedback: 'Technical report copied to clipboard',
      copyShareUrlCta: 'Copy shareable audit link',
      copiedShareUrlFeedback: 'Shareable audit link copied to clipboard',
      copyErrorFeedback: 'Clipboard unavailable. Select and copy manually.',
      mailtoSubjectPrefix: '[VibeShield] Express 24h Hardening Sprint ($500 / 480 €)',
    },
    quickFix: {
      eyebrow: 'QUICK-FIX GENERATOR · COPY & PASTE',
      title: 'Drop-in hardening snippet for your stack',
      subtitle:
        'Ready-to-paste configuration tailored to close the missing HTTP security headers and exposed production source maps found in this scan.',
      detectedPrefix: 'Detected:',
      sourceMapsTag: 'Public source maps (.js.map)',
      tabListLabel: 'Select configuration file for your stack',
      tabs: {
        next_config: 'next.config.ts',
        vercel_json: 'vercel.json',
        nginx_conf: 'nginx.conf',
      },
      copyButton: 'Copy snippet',
      copiedFeedback: 'Snippet copied to clipboard',
      copyErrorFeedback: 'Clipboard unavailable. Select and copy manually.',
      cleanTitle: 'No pending header or source map quick fixes',
      cleanDescription:
        'All inspected HTTP security headers are active and no public production source maps were detected.',
      cleanScopeNote:
        'Passive scanning does not inspect private repository code. To verify RLS policies, billing logic, or API authorization, check the audit options below.',
      limitationBadge: 'QUICK-FIX SCOPE LIMITATION',
      limitationText:
        'This snippet only hardens HTTP headers and hides browser source maps. It does not fix Supabase RLS policies, backend auth/IDOR flaws, rotation of exposed secrets, or Stripe webhook signature validation.',
      limitationCta: 'Fix everything in the Express 24h Sprint — $500',
    },
    errors: {
      INVALID_URL: 'Enter a valid URL (for example, https://your-app.com).',
      INVALID_PROTOCOL: 'Only public URLs over secure HTTPS are supported.',
      SSRF_BLOCKED: 'For security reasons, localhost, private IP ranges, and non-standard ports are blocked.',
      DNS_RESOLUTION_FAILED: 'Could not resolve the target hostname in public DNS.',
      TOO_MANY_REDIRECTS: 'The target exceeded the maximum redirect chain limit (3).',
      UPSTREAM_TIMEOUT: 'The target server took longer than 6 seconds to respond.',
      UPSTREAM_UNREACHABLE: 'Could not establish an HTTPS connection to the target host.',
      RATE_LIMITED: 'Rate limit exceeded for live scans. Please wait a few seconds and retry.',
      INVALID_REQUEST: 'Invalid scan request payload.',
    },
  },
  demo: {
    kicker: 'Sample technical dossier · VL-AUDIT-142',
    title: 'Demo Case: PulseCRM (Lovable + Supabase)',
    verdictPrefix: 'VERDICT:',
    verdictLabel: 'RESCUABLE WITH MODULAR REFACTOR',
    kpis: {
      healthScoreLabel: 'Health score',
      criticalRisksLabel: 'Critical findings',
      rescueDaysLabel: 'Rescue timeline',
      daysUnit: 'days',
    },
    tabs: {
      security: '01. RLS Security',
      telemetry: '02. Telemetry (SonarQube & LCP)',
      pr: '03. First Real PR (#142)',
    },
    securityTab: {
      simulateButton: 'Simulate unauthenticated request',
      simulatingLabel: 'Anonymous request executed',
      resetSimulationButton: 'Hide trace',
      simulationActiveNotice:
        'GET request without Authorization header: previously returned 1,420 customer records with tax IDs; after PR #142 Postgres RLS blocks it with HTTP 403.',
      viewModeLabels: {
        split: 'Side by side',
        before: 'Before only',
        after: 'After only',
      },
      beforeBadge: 'BEFORE · EXPOSED',
      afterBadge: 'AFTER · VERIFIED',
      unauthLabel: 'Request without Authorization header',
      testResultLabel: 'CI verification',
    },
    telemetryTab: {
      sectionTitle: 'Audit measurements (before vs. after)',
      beforeLabel: 'Before',
      afterLabel: 'After',
      sonarqubeTitle: 'SonarQube',
      devtoolsTitle: 'Chrome DevTools',
      sentryTitle: 'Sentry',
    },
    prTab: {
      prTitle: 'PR #142 — Lock customers RLS, anti-leak tests & AGENTS.md',
      branchLabel: 'Branch',
      checksHeading: 'CI checks (4/4)',
      filesHeading: 'Changed files (3)',
      allChecksPassedLabel: '4/4 checks passed',
    },
    summaryRow: {
      sonarqubeLabel: 'SonarQube Gate',
      devtoolsLabel: 'LCP (DevTools)',
      prPreviewLabel: 'First PR #142',
      checksSuffix: 'checks passed',
    },
  },
};
