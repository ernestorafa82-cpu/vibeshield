export type Locale = 'es' | 'en';
export type Currency = 'EUR' | 'USD';
export type StackType = 'web' | 'mobile' | 'both';

export type ModuleId =
  | 'auth_rls'
  | 'anti_regression_ci'
  | 'perf_sentry'
  | 'eaa_compliance'
  | 'flutter_mobile';

export type ModuleCategory =
  | 'security'
  | 'quality'
  | 'performance'
  | 'compliance'
  | 'mobile';

export type DemoTabId = 'security' | 'telemetry' | 'pr';
export type SecurityViewMode = 'split' | 'before' | 'after';

export const DIAGNOSTIC_CTA_EVENT = 'vibeshield:select-diagnostic' as const;
export const LOCALE_STORAGE_KEY = 'vibeshield_locale' as const;

export interface RescueModule {
  readonly id: ModuleId;
  readonly category: ModuleCategory;
  readonly price: Readonly<Record<Currency, number>>;
  readonly estimatedDays: number;
  readonly supportedStacks: readonly StackType[];
  readonly recommendedByDefault: boolean;
}

export interface DiagnosticOffer {
  readonly id: 'diagnostic_48h';
  readonly price: Readonly<Record<Currency, number>>;
  readonly estimatedDays: number;
  readonly deductibleOnRescue: boolean;
}

export interface CalculatorInput {
  readonly selectedModules: readonly ModuleId[];
  readonly includeDiagnostic: boolean;
  readonly stack: StackType;
  readonly currency: Currency;
}

export interface CalculatorEstimate {
  readonly selectedModules: readonly ModuleId[];
  readonly includeDiagnostic: boolean;
  readonly stack: StackType;
  readonly currency: Currency;
  readonly modulesSubtotal: number;
  readonly diagnosticFee: number;
  readonly diagnosticDiscount: number;
  readonly totalPrice: number;
  readonly estimatedDays: number;
  readonly isDiagnosticOnly: boolean;
  readonly hasSelection: boolean;
}

export interface QuoteModalFormValues {
  readonly clientName: string;
  readonly clientEmail: string;
  readonly repositoryUrl: string;
  readonly notes: string;
}

export interface SiteConfig {
  readonly brandName: string;
  readonly siteUrl: string;
  readonly hasExplicitSiteUrl: boolean;
  readonly contactEmail: string;
  readonly bookingUrl: string | null;
  readonly expressCheckoutUrl: string | null;
  readonly auditCheckoutUrl: string | null;
  readonly defaultLocale: Locale;
}

export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low' | 'pass';

export type FindingCategory =
  | 'headers'
  | 'source_maps'
  | 'secrets'
  | 'cookies'
  | 'security_txt';

export type ScanCheckId =
  | 'header-csp'
  | 'header-hsts'
  | 'header-frame'
  | 'header-nosniff'
  | 'header-referrer'
  | 'header-permissions'
  | 'source-maps'
  | 'exposed-secret'
  | 'secrets-clean'
  | 'supabase-anon-exposure'
  | 'cookie-hygiene'
  | 'security-txt';

export type ScanGrade = 'A' | 'B' | 'C' | 'D' | 'F';

export interface ScanFinding {
  readonly id: string;
  readonly checkId: ScanCheckId;
  readonly category: FindingCategory;
  readonly severity: FindingSeverity;
  readonly title: string;
  readonly description: string;
  readonly evidence: string | null;
  readonly recommendation: string;
  readonly scoreDeduction: number;
}

export interface ScanHeaderSummary {
  readonly name: string;
  readonly present: boolean;
  readonly value: string | null;
}

export interface ScanSeverityCounts {
  readonly critical: number;
  readonly high: number;
  readonly medium: number;
  readonly low: number;
  readonly pass: number;
}

export interface ScanReport {
  readonly targetUrl: string;
  readonly finalUrl: string;
  readonly scannedAt: string;
  readonly durationMs: number;
  readonly httpStatus: number;
  readonly redirectCount: number;
  readonly score: number;
  readonly grade: ScanGrade;
  readonly severityCounts: ScanSeverityCounts;
  readonly findings: readonly ScanFinding[];
  readonly inspectedBundles: readonly string[];
  readonly headers: readonly ScanHeaderSummary[];
  readonly securityTxtFound: boolean;
}

export type QuickFixTargetId = 'next_config' | 'vercel_json' | 'nginx_conf';

export type QuickFixCheckId =
  | 'header-csp'
  | 'header-hsts'
  | 'header-frame'
  | 'header-nosniff'
  | 'header-referrer'
  | 'header-permissions'
  | 'source-maps';

export interface QuickFixSnippet {
  readonly target: QuickFixTargetId;
  readonly filename: string;
  readonly language: 'typescript' | 'json' | 'nginx';
  readonly code: string;
}

export interface QuickFixBundle {
  readonly hasIssues: boolean;
  readonly missingCheckIds: readonly QuickFixCheckId[];
  readonly missingHeaderNames: readonly string[];
  readonly hasExposedSourceMaps: boolean;
  readonly snippets: readonly QuickFixSnippet[];
}

export type ScanErrorCode =
  | 'INVALID_URL'
  | 'INVALID_PROTOCOL'
  | 'SSRF_BLOCKED'
  | 'DNS_RESOLUTION_FAILED'
  | 'TOO_MANY_REDIRECTS'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_UNREACHABLE'
  | 'RATE_LIMITED'
  | 'INVALID_REQUEST';

export interface ScanRequestPayload {
  readonly url: string;
  readonly locale?: Locale;
}

export type ScanApiResponse =
  | {
      readonly ok: true;
      readonly report: ScanReport;
    }
  | {
      readonly ok: false;
      readonly error: {
        readonly code: ScanErrorCode;
        readonly message: string;
      };
    };

export interface Dictionary {
  readonly meta: {
    readonly homeTitle: string;
    readonly homeDescription: string;
    readonly demoTitle: string;
    readonly demoDescription: string;
    readonly scanTitle: string;
    readonly scanDescription: string;
  };
  readonly nav: {
    readonly howItWorks: string;
    readonly calculator: string;
    readonly demoXray: string;
    readonly liveScanner: string;
    readonly diagnosticCta: string;
    readonly demoBreadcrumbRoot: string;
    readonly demoBreadcrumbSection: string;
    readonly demoCaseName: string;
    readonly loadModulesCta: string;
    readonly switchLanguageLabel: string;
  };
  readonly hero: {
    readonly badge: string;
    readonly title: string;
    readonly subtitle: string;
    readonly primaryCta: string;
    readonly secondaryCta: string;
    readonly scanCta: string;
    readonly pipelineCard: {
      readonly title: string;
      readonly branch: string;
      readonly statusLabel: string;
      readonly checks: readonly {
        readonly id: string;
        readonly label: string;
        readonly detail: string;
      }[];
    };
  };
  readonly problemSolution: {
    readonly sectionTitle: string;
    readonly sectionSubtitle: string;
    readonly problem: {
      readonly badge: string;
      readonly title: string;
      readonly statHighlight: string;
      readonly description: string;
      readonly bullets: readonly string[];
    };
    readonly solution: {
      readonly badge: string;
      readonly title: string;
      readonly description: string;
      readonly pillars: readonly {
        readonly key: string;
        readonly title: string;
        readonly detail: string;
      }[];
    };
  };
  readonly journey: {
    readonly sectionTitle: string;
    readonly sectionSubtitle: string;
    readonly steps: readonly {
      readonly stepNumber: string;
      readonly title: string;
      readonly priceRange: string;
      readonly duration: string;
      readonly description: string;
      readonly highlight?: string;
    }[];
  };
  readonly calculator: {
    readonly sectionTitle: string;
    readonly sectionSubtitle: string;
    readonly stackLabel: string;
    readonly stacks: Readonly<
      Record<StackType, { readonly label: string; readonly hint: string }>
    >;
    readonly modules: Readonly<
      Record<
        ModuleId,
        {
          readonly title: string;
          readonly description: string;
          readonly deliverables: readonly string[];
        }
      >
    >;
    readonly diagnosticAddon: {
      readonly title: string;
      readonly subtitle: string;
      readonly badge: string;
    };
    readonly summary: {
      readonly heading: string;
      readonly modulesCountLabel: string;
      readonly stackSummaryLabel: string;
      readonly subtotalLabel: string;
      readonly diagnosticFeeLabel: string;
      readonly diagnosticCreditLabel: string;
      readonly totalLabel: string;
      readonly timelineLabel: string;
      readonly daysUnit: string;
      readonly requestCta: string;
      readonly resetCta: string;
      readonly emptyWarning: string;
      readonly diagnosticOnlyBadge: string;
    };
  };
  readonly modal: {
    readonly title: string;
    readonly subtitle: string;
    readonly closeLabel: string;
    readonly fields: {
      readonly nameLabel: string;
      readonly namePlaceholder: string;
      readonly emailLabel: string;
      readonly emailPlaceholder: string;
      readonly repoLabel: string;
      readonly repoPlaceholder: string;
      readonly notesLabel: string;
      readonly notesPlaceholder: string;
    };
    readonly summaryHeading: string;
    readonly copyButton: string;
    readonly copiedFeedback: string;
    readonly copyErrorFeedback: string;
    readonly mailtoButton: string;
    readonly bookingButton: string;
    readonly mailtoSubjectPrefix: string;
    readonly footerNote: string;
  };
  readonly guaranteesFaq: {
    readonly guaranteesTitle: string;
    readonly guarantees: readonly {
      readonly id: string;
      readonly title: string;
      readonly description: string;
    }[];
    readonly faqTitle: string;
    readonly faqSubtitle: string;
    readonly faqs: readonly {
      readonly id: string;
      readonly question: string;
      readonly answer: string;
    }[];
  };
  readonly footer: {
    readonly tagline: string;
    readonly rights: string;
    readonly noDatabaseNote: string;
    readonly links: {
      readonly home: string;
      readonly demo: string;
      readonly scan: string;
      readonly calculator: string;
      readonly contact: string;
    };
  };
  readonly scan: {
    readonly eyebrow: string;
    readonly title: string;
    readonly subtitle: string;
    readonly inputLabel: string;
    readonly inputPlaceholder: string;
    readonly submitButton: string;
    readonly scanningButton: string;
    readonly legalNote: string;
    readonly loadingSteps: readonly string[];
    readonly scoreCard: {
      readonly heading: string;
      readonly scoreLabel: string;
      readonly gradeLabel: string;
      readonly finalUrlLabel: string;
      readonly statusLabel: string;
      readonly redirectsLabel: string;
      readonly bundlesLabel: string;
      readonly durationLabel: string;
    };
    readonly severities: Readonly<Record<FindingSeverity, string>>;
    readonly categories: Readonly<Record<FindingCategory, string>>;
    readonly findingsSection: {
      readonly heading: string;
      readonly filterAllLabel: string;
      readonly evidenceLabel: string;
      readonly recommendationLabel: string;
      readonly noEvidenceLabel: string;
      readonly emptyFilterLabel: string;
    };
    readonly headersSection: {
      readonly heading: string;
      readonly presentLabel: string;
      readonly missingLabel: string;
    };
    readonly expressSprint: {
      readonly badge: string;
      readonly title: string;
      readonly priceBadge: string;
      readonly subtitle: string;
      readonly guarantees: readonly string[];
      readonly checkoutCta: string;
      readonly auditCheckoutCta: string;
      readonly emailCta: string;
      readonly copySummaryCta: string;
      readonly copiedSummaryFeedback: string;
      readonly copyShareUrlCta: string;
      readonly copiedShareUrlFeedback: string;
      readonly copyErrorFeedback: string;
      readonly mailtoSubjectPrefix: string;
    };
    readonly quickFix: {
      readonly eyebrow: string;
      readonly title: string;
      readonly subtitle: string;
      readonly detectedPrefix: string;
      readonly sourceMapsTag: string;
      readonly tabListLabel: string;
      readonly tabs: Readonly<Record<QuickFixTargetId, string>>;
      readonly copyButton: string;
      readonly copiedFeedback: string;
      readonly copyErrorFeedback: string;
      readonly cleanTitle: string;
      readonly cleanDescription: string;
      readonly cleanScopeNote: string;
      readonly limitationBadge: string;
      readonly limitationText: string;
      readonly limitationCta: string;
    };
    readonly errors: Readonly<Record<ScanErrorCode, string>>;
  };
  readonly demo: {
    readonly kicker: string;
    readonly title: string;
    readonly verdictPrefix: string;
    readonly verdictLabel: string;
    readonly kpis: {
      readonly healthScoreLabel: string;
      readonly criticalRisksLabel: string;
      readonly rescueDaysLabel: string;
      readonly daysUnit: string;
    };
    readonly tabs: {
      readonly security: string;
      readonly telemetry: string;
      readonly pr: string;
    };
    readonly securityTab: {
      readonly simulateButton: string;
      readonly simulatingLabel: string;
      readonly resetSimulationButton: string;
      readonly simulationActiveNotice: string;
      readonly viewModeLabels: Readonly<Record<SecurityViewMode, string>>;
      readonly beforeBadge: string;
      readonly afterBadge: string;
      readonly unauthLabel: string;
      readonly testResultLabel: string;
    };
    readonly telemetryTab: {
      readonly sectionTitle: string;
      readonly beforeLabel: string;
      readonly afterLabel: string;
      readonly sonarqubeTitle: string;
      readonly devtoolsTitle: string;
      readonly sentryTitle: string;
    };
    readonly prTab: {
      readonly prTitle: string;
      readonly branchLabel: string;
      readonly checksHeading: string;
      readonly filesHeading: string;
      readonly allChecksPassedLabel: string;
    };
    readonly summaryRow: {
      readonly sonarqubeLabel: string;
      readonly devtoolsLabel: string;
      readonly prPreviewLabel: string;
      readonly checksSuffix: string;
    };
  };
}

export interface SecuritySnapshot {
  readonly status: 'vulnerable' | 'hardened';
  readonly method: 'GET' | 'POST';
  readonly endpoint: string;
  readonly httpStatus: number;
  readonly httpStatusText: string;
  readonly payloadJson: string;
  readonly highlights: readonly string[];
  readonly testBadge: string;
  readonly testPassed: boolean;
}

export interface TelemetryMetric {
  readonly id: string;
  readonly tool: 'sonarqube' | 'chrome_devtools' | 'sentry';
  readonly label: string;
  readonly beforeValue: string;
  readonly afterValue: string;
  readonly improvementBadge: string;
  readonly statusBefore: 'failed' | 'warning';
  readonly statusAfter: 'passed';
  readonly sparklinePoints?: readonly number[];
}

export interface PrDiffLine {
  readonly type: 'context' | 'add' | 'remove';
  readonly lineNumber: string;
  readonly content: string;
}

export interface PrDiffFile {
  readonly path: string;
  readonly language: 'sql' | 'typescript' | 'markdown';
  readonly additions: number;
  readonly deletions: number;
  readonly lines: readonly PrDiffLine[];
}

export interface CiCheckItem {
  readonly id: string;
  readonly name: string;
  readonly status: 'passed';
  readonly duration: string;
  readonly detail: string;
}

export interface DemoCaseData {
  readonly id: string;
  readonly clientName: string;
  readonly sourceStack: string;
  readonly recommendedModules: readonly ModuleId[];
  readonly healthScore: {
    readonly before: number;
    readonly after: number;
    readonly max: number;
  };
  readonly criticalRisks: {
    readonly before: number;
    readonly after: number;
  };
  readonly rescueDays: number;
  readonly security: {
    readonly before: SecuritySnapshot;
    readonly after: SecuritySnapshot;
    readonly simulatedRequestHeaders: readonly string[];
  };
  readonly telemetry: {
    readonly sonarqubeGateBefore: 'FAILED';
    readonly sonarqubeGateAfter: 'PASSED';
    readonly duplicationBefore: string;
    readonly duplicationAfter: string;
    readonly lcpBefore: string;
    readonly lcpAfter: string;
    readonly lcpSparkline: readonly number[];
    readonly metrics: readonly TelemetryMetric[];
  };
  readonly pullRequest: {
    readonly number: number;
    readonly title: string;
    readonly branch: string;
    readonly baseBranch: string;
    readonly author: string;
    readonly summary: string;
    readonly checks: readonly CiCheckItem[];
    readonly files: readonly PrDiffFile[];
  };
}
