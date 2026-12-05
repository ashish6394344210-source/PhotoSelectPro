import React from 'react';
import {
  ArrowRight,
  Check,
  FolderSync,
  Heart,
  Lock,
  Moon,
  Smartphone,
  Sun,
  FileSpreadsheet,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GENERATED_ASSETS } from '../types';

interface LandingPageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onNavigateAuth: (view: 'login' | 'register') => void;
  onOpenTokenModal: () => void;
}

export function LandingPage({
  theme,
  onToggleTheme,
  onNavigateAuth,
  onOpenTokenModal,
}: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0D0D0F] text-neutral-900 dark:text-[#F5F5F3] transition-colors">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-neutral-200/80 dark:border-neutral-800/80 bg-[#FAF9F6]/90 dark:bg-[#0D0D0F]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="shrink-0">
            <BrandLogo size="md" />
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-neutral-600 dark:text-neutral-300">
            <a
              href="#workflow"
              className="hover:text-neutral-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#drive"
              className="hover:text-neutral-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Google Drive
            </a>
            <a
              href="#client-portal"
              className="hover:text-neutral-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Client Portal
            </a>
            <a
              href="#pricing"
              className="hover:text-neutral-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onNavigateAuth('login')}
            className="px-4 py-2 text-xs font-semibold tracking-wide rounded-lg bg-neutral-900 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            Photographer Login
          </button>
        </div>
      </header>

      {/* Editorial Split-Screen Hero */}
      <section id="top" className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div className="space-y-6">
              <p className="text-xs font-medium tracking-[0.2em] text-[#9E7D4A] dark:text-[#C6A87C]">
                Wedding · Pre-Wedding · Editorial Studios
              </p>
              <h1
                className="font-serif font-semibold text-4xl sm:text-5xl lg:text-[3.6rem] leading-[1.06] tracking-tight text-neutral-950 dark:text-[#F5F5F3]"
                style={{ textWrap: 'balance' }}
              >
                Professional Photography. Simplified Selection.
              </h1>
              <p className="text-base sm:text-lg text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-xl">
                Connect your Google Drive folders, curate high-volume wedding galleries in minutes, and send private links your clients open instantly on mobile—with zero client sign-ups or app installs.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateAuth('register')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold bg-neutral-950 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F] hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  Start Studio Workspace
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenTokenModal}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl text-sm font-medium border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800/60 transition-colors whitespace-nowrap"
                >
                  Open Client Gallery Link
                </button>
              </div>
            </div>

            <div className="pt-10 mt-10 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-500 dark:text-neutral-400">
              <div className="flex items-center gap-4">
                <span>Photographer-only login</span>
                <span aria-hidden="true">·</span>
                <span>Zero client registration</span>
                <span aria-hidden="true">·</span>
                <span>Private Google Drive proxy</span>
              </div>
              <button
                type="button"
                onClick={onToggleTheme}
                className="inline-flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300 hover:text-[#B5925B] dark:hover:text-[#C6A87C] transition-colors whitespace-nowrap"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[380px] lg:min-h-[520px] rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-900">
              <img
                src={GENERATED_ASSETS.heroWedding}
                alt="Editorial wedding couple walking through sunlit stone cloister"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
                <div>
                  <p className="text-xs text-[#E5D0AD] tracking-wide">
                    Live Private Client Gallery · Satyam &amp; Shashi Wedding
                  </p>
                  <p className="font-serif text-2xl font-semibold mt-1">
                    1,200 photographs · 200 album selects
                  </p>
                </div>
                <div className="font-mono tabular-nums text-xs text-neutral-200 bg-black/50 backdrop-blur-sm border border-white/15 rounded-lg px-3.5 py-2 shrink-0">
                  150 / 200 Selected · 75%
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Capability Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-14 pt-10 border-t border-neutral-200 dark:border-neutral-800">
          {[
            { label: 'Gallery Capacity', value: '3,000+ Photos', note: 'Lazy-loaded optimized previews' },
            { label: 'Client Friction', value: 'Zero Login', note: 'Direct private link & QR access' },
            { label: 'Drive Security', value: 'Read-Only API', note: 'Private files proxied securely' },
            { label: 'Delivery Exports', value: 'PDF · CSV · ZIP', note: 'Lightroom filenames & originals' },
          ].map((stat) => (
            <div key={stat.label} className="space-y-1">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">{stat.label}</p>
              <p className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-neutral-950 dark:text-[#F5F5F3]">
                {stat.value}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">{stat.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Workflow Section */}
      <section
        id="workflow"
        className="border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111114] py-20"
      >
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mb-14">
            <p className="text-xs font-medium tracking-[0.18em] text-[#9E7D4A] dark:text-[#C6A87C]">
              Studio to Client in Four Steps
            </p>
            <h2
              className="font-serif text-3xl sm:text-4xl font-semibold mt-3 text-neutral-950 dark:text-[#F5F5F3]"
              style={{ textWrap: 'balance' }}
            >
              Built for the exact pace of wedding and editorial delivery
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                num: '01',
                title: 'Connect Google Drive',
                body: 'Authorize read-only Google Drive access, browse multi-day wedding folders, and import thumbnails without duplicating files.',
                icon: FolderSync,
              },
              {
                num: '02',
                title: 'Configure Limits & Link',
                body: 'Set exact album selection caps, deadlines, gallery expiry dates, and optional password protection with one-click WhatsApp copy.',
                icon: Lock,
              },
              {
                num: '03',
                title: 'Effortless Client Picking',
                body: 'Clients tap Like or Reject on any mobile browser or desktop lightbox—no account, no Gmail login, and instant progress counters.',
                icon: Heart,
              },
              {
                num: '04',
                title: 'Lock & Export Originals',
                body: 'Receive instant submission alerts, export PDF/CSV/Lightroom filename lists, and download original Drive files as an on-demand ZIP.',
                icon: FileSpreadsheet,
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.num}
                  className="p-6 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#FAF9F6] dark:bg-[#16161A] flex flex-col justify-between gap-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-[#9E7D4A] dark:text-[#C6A87C]">
                      {step.num}.
                    </span>
                    <Icon className="w-4 h-4 text-neutral-500 dark:text-neutral-400" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-base font-semibold text-neutral-950 dark:text-[#F5F5F3]">
                      {step.title}
                    </h3>
                    <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      {step.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Google Drive & Client Showcase */}
      <section id="drive" className="max-w-7xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-6">
            <p className="text-xs font-medium tracking-[0.18em] text-[#9E7D4A] dark:text-[#C6A87C]">
              Google Drive Sync &amp; Mobile Companion
            </p>
            <h2
              className="font-serif text-3xl sm:text-4xl font-semibold text-neutral-950 dark:text-[#F5F5F3]"
              style={{ textWrap: 'balance' }}
            >
              Keep master files in Drive. Share private proofs anywhere.
            </h2>
            <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Your Google Drive folders remain private—never opened to public links. PhotoSelect Pro reads image metadata, caches optimized gallery previews securely, detects newly uploaded retouches on re-sync, and keeps Web and Android studio dashboards synchronized in real time.
            </p>
            <ul className="space-y-3 text-sm text-neutral-700 dark:text-neutral-300">
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-[#B5925B] dark:text-[#C6A87C] mt-0.5 shrink-0" />
                <span>Multi-folder imports with automatic duplicate detection by Drive File ID</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-[#B5925B] dark:text-[#C6A87C] mt-0.5 shrink-0" />
                <span>Immutable submission snapshots so original client picks are always preserved</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-[#B5925B] dark:text-[#C6A87C] mt-0.5 shrink-0" />
                <span>Responsive Android Studio Mode &amp; mobile-first client browser portal</span>
              </li>
            </ul>
          </div>

          <div id="client-portal" className="lg:col-span-7 grid grid-cols-2 gap-4">
            <div className="space-y-4">
              <div className="rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 aspect-[4/3] bg-neutral-900">
                <img
                  src={GENERATED_ASSETS.weddingCeremony}
                  alt="Candlelit palace reception photograph"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 aspect-[4/3] bg-neutral-900">
                <img
                  src={GENERATED_ASSETS.bridalDetail}
                  alt="Bridal heirloom jewelry macro detail"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-900 relative">
              <img
                src={GENERATED_ASSETS.preweddingPortrait}
                alt="Minimalist architectural pre-wedding couple portrait"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono">PSP_0042.JPG</span>
                  <span className="inline-flex items-center gap-1 text-[#E5D0AD]">
                    <Smartphone className="w-3.5 h-3.5" /> Mobile Ready
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Subscription-Ready Plans */}
      <section
        id="pricing"
        className="border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111114] py-20"
      >
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
            <div>
              <p className="text-xs font-medium tracking-[0.18em] text-[#9E7D4A] dark:text-[#C6A87C]">
                Transparent Studio Plans
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold mt-2 text-neutral-950 dark:text-[#F5F5F3]">
                Built to scale from solo shooters to multi-team ateliers
              </h2>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Billing is currently in preview mode — all core features unlocked while configuring your studio.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                name: 'Starter',
                audience: 'For independent portrait photographers',
                price: '$19',
                cadence: '/ month',
                limits: [
                  'Up to 10 active projects',
                  '5,000 imported photo records',
                  'Private token galleries & QR codes',
                  'CSV & filename list exports',
                ],
                featured: false,
              },
              {
                name: 'Professional',
                audience: 'For wedding & event studios',
                price: '$49',
                cadence: '/ month',
                limits: [
                  'Up to 60 active projects',
                  '50,000 imported photo records',
                  'Multi-folder Google Drive sync',
                  'PDF reports & on-demand ZIP downloads',
                ],
                featured: true,
              },
              {
                name: 'Studio',
                audience: 'For high-volume multi-editor houses',
                price: '$99',
                cadence: '/ month',
                limits: [
                  'Unlimited active projects',
                  '250,000 imported photo records',
                  'Multi-member studio workflow support',
                  'Priority Drive sync & custom branding',
                ],
                featured: false,
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className={`p-7 rounded-2xl border flex flex-col justify-between gap-8 ${
                  plan.featured
                    ? 'border-[#C6A87C] bg-[#FAF9F6] dark:bg-[#17171B]'
                    : 'border-neutral-200 dark:border-neutral-800 bg-[#FAF9F6] dark:bg-[#141417]'
                }`}
              >
                <div className="space-y-4">
                  <div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">{plan.audience}</p>
                    <h3 className="font-serif text-2xl font-semibold mt-1 text-neutral-950 dark:text-[#F5F5F3]">
                      {plan.name}
                    </h3>
                  </div>
                  <div className="flex items-baseline gap-1 font-mono tabular-nums">
                    <span className="text-3xl font-semibold text-neutral-950 dark:text-[#F5F5F3]">
                      {plan.price}
                    </span>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      {plan.cadence}
                    </span>
                  </div>
                  <ul className="space-y-2.5 pt-4 border-t border-neutral-200 dark:border-neutral-800 text-sm text-neutral-700 dark:text-neutral-300">
                    {plan.limits.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#B5925B] dark:text-[#C6A87C] mt-0.5 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateAuth('register')}
                  className={`w-full py-2.5 px-4 rounded-xl text-sm font-semibold transition-opacity hover:opacity-90 ${
                    plan.featured
                      ? 'bg-neutral-950 text-white dark:bg-[#C6A87C] dark:text-[#0D0D0F]'
                      : 'border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100'
                  }`}
                >
                  Create Photographer Account
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Clean Editorial Footer */}
      <footer className="border-t border-neutral-200 dark:border-neutral-800 py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500 dark:text-neutral-400">
          <BrandLogo size="sm" />
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigateAuth('login')}
              className="hover:text-neutral-900 dark:hover:text-white transition-colors"
            >
              Photographer Sign In
            </button>
            <button
              type="button"
              onClick={onOpenTokenModal}
              className="hover:text-neutral-900 dark:hover:text-white transition-colors"
            >
              Client Gallery Access
            </button>
            <span>© {new Date().getFullYear()} PhotoSelect Pro</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
