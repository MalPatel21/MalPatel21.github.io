import { defineConfig, fontProviders, logHandlers } from 'astro/config'
import sitemap from '@astrojs/sitemap'
import robotsTxt from 'astro-robots-txt'
import unocss from 'unocss/astro'
import astroExpressiveCode from 'astro-expressive-code'
import mdx from '@astrojs/mdx'
import { unified } from '@astrojs/markdown-remark'

import { remarkPlugins, rehypePlugins } from './plugins'
import { SITE } from './src/config'

const sansFallbacks = [
  'ui-sans-serif',
  'system-ui',
  '"Apple Color Emoji"',
  '"Segoe UI Emoji"',
  '"Segoe UI Symbol"',
  '"Noto Color Emoji"',
  'sans-serif',
]

const monoFallbacks = [
  'ui-monospace',
  'SFMono-Regular',
  'Menlo',
  'Monaco',
  'Consolas',
  '"Liberation Mono"',
  '"Courier New"',
  'monospace',
]

// The characters each Montserrat file covers
const MONTSERRAT_LATIN: [string, ...string[]] = [
  'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
]
const MONTSERRAT_LATIN_EXT: [string, ...string[]] = [
  'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
]

// https://docs.astro.build/en/reference/configuration-reference/
export default defineConfig({
  site: SITE.website,
  base: SITE.base,
  build: {
    inlineStylesheets: 'never',
  },
  integrations: [
    sitemap(),
    robotsTxt(),
    unocss({ injectReset: true }),
    astroExpressiveCode(),
    mdx(),
  ],
  markdown: {
    syntaxHighlight: false,
    processor: unified({
      remarkPlugins: remarkPlugins,
      rehypePlugins: rehypePlugins,
    }),
  },
  fonts: [
    {
      // Self-hosted, from https://github.com/formgong-hq/lattice-astro
      // SIL Open Font License: public/licences/montserrat-OFL.txt
      provider: fontProviders.local(),
      name: 'Montserrat',
      cssVariable: '--font-sans',
      fallbacks: sansFallbacks,
      options: {
        variants: [
          {
            src: ['./src/assets/fonts/montserrat-normal-100-600-latin.woff2'],
            weight: '100 600',
            style: 'normal',
            unicodeRange: MONTSERRAT_LATIN,
          },
          {
            src: [
              './src/assets/fonts/montserrat-normal-100-600-latin-ext.woff2',
            ],
            weight: '100 600',
            style: 'normal',
            unicodeRange: MONTSERRAT_LATIN_EXT,
          },
        ],
      },
    },
    {
      provider: fontProviders.fontsource(),
      name: 'DM Mono',
      cssVariable: '--font-mono',
      weights: [400],
      styles: ['normal'],
      subsets: ['latin'],
      formats: ['woff2'],
      fallbacks: monoFallbacks,
    },
    {
      provider: fontProviders.google(),
      name: 'Inter',
      cssVariable: '--font-og-sans',
      weights: [400],
      styles: ['normal'],
      subsets: ['latin'],
      formats: ['woff'],
      fallbacks: sansFallbacks,
      options: {
        experimental: {
          variableAxis: {
            opsz: ['24'],
          },
        },
      },
    },
  ],
  image: {
    // https://docs.astro.build/en/guides/images/#responsive-image-behavior
    // Used for all local (except `/public`) and authorized remote images using `![]()` syntax; not configurable per-image
    // Used for all `<Image />` and `<Picture />` components unless overridden with `layout` prop
    layout: 'constrained',
    responsiveStyles: true,
    domains: SITE.imageDomains,
  },
  security: {
    // Allow Giscus iframe to load local styles
    // 1. Allow Giscus through Astro's dev request filter without warning
    allowedDomains: [
      {
        hostname: 'giscus.app',
        protocol: 'https',
      },
    ],
  },
  vite: {
    logLevel: 'warn',
    build: { chunkSizeWarningLimit: 1200 },
    server: {
      headers: {
        // 2. Satisfy the browser's CORS check for Giscus theme CSS and fonts
        'Access-Control-Allow-Origin': 'https://giscus.app',
      },
    },
  },
  logger: logHandlers.node({ level: 'info' }),
  experimental: {
    contentIntellisense: true,
    chromeDevtoolsWorkspace: true,
  },
})
