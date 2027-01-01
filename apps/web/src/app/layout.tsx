import { capabilities } from "@/lib/capabilities";
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import {
  Inter,
  Lora,
  Fraunces,
  Literata,
  Manrope,
  Nunito_Sans,
  Outfit,
  Source_Sans_3,
} from "next/font/google";
import { AuthProvider } from "@/components/AuthModal";
import { CreateActionMenu } from "@/components/CreateActionMenu";
import { PortalShell } from "@/components/PortalShell";
import { PreferencesProvider } from "@/components/PreferencesProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { VisitTelemetry } from "@/components/VisitTelemetry";
import {
  BRAND_SUPPORT,
  BRAND_TAGLINE,
  PUBLIC_LAUNCH_LABEL,
  PUBLIC_LAUNCH_ISO,
} from "@/lib/launch";
import { sys, templates } from "@/lib/config";
import { DEFAULT_THEME_ID, THEME_STORAGE_KEY } from "@/lib/themes";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const lora = Lora({ variable: "--font-lora", subsets: ["latin"] });

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], weight: "800" });

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

const literata = Literata({
  variable: "--font-literata",
  subsets: ["latin"],
});

const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin"],
});

const nunito = Nunito_Sans({
  variable: "--font-nunito",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const site =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
  "http://localhost:3000";

const brand = templates.brand();
const paths = sys.paths();

/** Apply saved theme before paint to avoid flash. */
const themeBootScript = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var d=${JSON.stringify(DEFAULT_THEME_ID)};var ok=["brand-day","brand-warm","brand-night","monsoon","ember-graphite"];var t=localStorage.getItem(k);document.documentElement.setAttribute("data-theme",ok.indexOf(t)>=0?t:d);}catch(e){document.documentElement.setAttribute("data-theme",${JSON.stringify(DEFAULT_THEME_ID)});}})();`;

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: {
    default: brand.name,
    template: `%s · ${brand.name}`,
  },
  description: `${BRAND_TAGLINE}. ${BRAND_SUPPORT} Public launch ${PUBLIC_LAUNCH_LABEL}.`,
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: paths.brandFavicon, type: "image/png", sizes: "64x64" },
    ],
  },
  openGraph: {
    title: brand.name,
    description: `${BRAND_TAGLINE}. ${BRAND_SUPPORT}`,
    url: site,
    siteName: brand.name,
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: paths.brandLogoSolid,
        width: 1254,
        height: 1254,
        alt: brand.name,
      },
    ],
  },
  twitter: {
    card: "summary",
    title: brand.name,
    description: `${BRAND_TAGLINE}. ${BRAND_SUPPORT}`,
    images: [paths.brandLogoSolid],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#02274B",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      data-telemetry={capabilities().features.telemetry ? "enabled" : undefined}
      lang="en"
      data-theme={DEFAULT_THEME_ID}
      className={`${inter.variable} ${lora.variable} ${fraunces.variable} ${literata.variable} ${sourceSans.variable} ${nunito.variable} ${outfit.variable} ${manrope.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="surface-grain min-h-full overflow-x-hidden antialiased">
        <ThemeProvider>
          <AuthProvider sandbox={process.env.JANARK_PUBLIC_SANDBOX==="jan-2027"} previewUntil={process.env.JANARK_READ_ONLY_PREVIEW === "1"
            ? Date.parse(PUBLIC_LAUNCH_ISO + "T00:00:00+05:30") : 0}>
            <PreferencesProvider>
              <Suspense fallback={null}>
                {capabilities().features.telemetry && <VisitTelemetry />}
              </Suspense>
              <Suspense fallback={null}>
                <PortalShell>{children}</PortalShell>
              </Suspense>
              <CreateActionMenu />
            </PreferencesProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
