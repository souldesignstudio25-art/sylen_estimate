import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Toaster } from '@/components/ui/toaster'
import { TypographyInjector } from '@/components/typography/typography-injector'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://sylendesign.com'),
  title: 'SYLEN ENQUIRIES | Architecture & Interior Cost Estimator',
  description:
    'Discover an indicative architectural investment shaped around the way you live. Explore tailored cost estimates and curated finish levels on SYLEN ENQUIRIES by SYLEN DESIGNS.',
  generator: 'Next.js',
  alternates: {
    canonical: 'https://sylendesign.com',
  },
  openGraph: {
    title: 'SYLEN ENQUIRIES | Architecture & Interior Cost Estimator',
    description:
      'Discover an indicative architectural investment shaped around the way you live. Tailored ballpark estimates on SYLEN ENQUIRIES by SYLEN DESIGNS.',
    url: 'https://sylendesign.com',
    siteName: 'SYLEN ENQUIRIES',
    locale: 'en_IN',
    type: 'website',
    images: [
      {
        url: '/images/sylen-editorial-room.png',
        width: 1200,
        height: 630,
        alt: 'SYLEN ENQUIRIES — Architecture & Interior Cost Estimator',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SYLEN ENQUIRIES | Architecture & Interior Cost Estimator',
    description:
      'Discover an indicative budget for your interior design and exterior architecture on SYLEN ENQUIRIES by SYLEN DESIGNS.',
    images: ['/images/sylen-editorial-room.png'],
  },
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#f7f5f0',
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': 'https://sylendesign.com/#organization',
      name: 'SYLEN DESIGNS',
      url: 'https://sylendesign.com',
      email: 'sylen@sdesign.co.in',
      logo: 'https://sylendesign.com/icon.svg',
      description: 'Architecture & Spatial Practice based in Kerala, India.',
    },
    {
      '@type': 'WebSite',
      '@id': 'https://sylendesign.com/#website',
      url: 'https://sylendesign.com',
      name: 'SYLEN ENQUIRIES',
      publisher: {
        '@id': 'https://sylendesign.com/#organization',
      },
    },
    {
      '@type': 'WebApplication',
      '@id': 'https://sylendesign.com/#estimator',
      url: 'https://sylendesign.com',
      name: 'SYLEN ENQUIRIES — Architecture & Interior Cost Estimator',
      applicationCategory: 'DesignApplication',
      operatingSystem: 'All',
      browserRequirements: 'Requires JavaScript',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
      },
    },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="antialiased">
        <TypographyInjector />
        {children}
        <Toaster />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
