import type { Site, Ui, Features } from './types'

export const SITE: Site = {
  website: 'https://malpatel21.github.io/',
  base: '/',
  title: 'Malika Patel',
  description: 'Data science and machine learning',
  author: 'Malika Patel',
  lang: 'en',
  ogLocale: 'en_US',
  imageDomains: ['cdn.bsky.app', 'images.unsplash.com'],
}

export const UI: Ui = {
  // Hidden pages live in `src/pages/_hidden/`. To restore one, move it back to
  // `src/pages/` and add an entry for it here.
  internalNavs: [
    {
      path: '/projects',
      title: 'Projects',
      displayMode: 'alwaysText',
      text: 'Projects',
    },
    {
      path: '/experience',
      title: 'Experience',
      displayMode: 'alwaysText',
      text: 'Experience',
    },
    {
      path: '/photos',
      title: 'Photos',
      displayMode: 'alwaysText',
      text: 'Photos',
    },
    {
      path: '/interests',
      title: 'Interests',
      displayMode: 'alwaysText',
      text: 'Interests',
    },
    {
      path: '/#contact',
      title: 'Contact me',
      displayMode: 'alwaysText',
      text: 'Contact me',
    },
  ],
  socialLinks: [
    {
      link: 'https://github.com/MalPatel21',
      title: 'Malika Patel on GitHub',
      displayMode: 'alwaysIcon',
      icon: 'i-uil-github-alt',
      iconSolid: 'i-solid-github-alt',
    },
    {
      link: 'https://www.linkedin.com/in/patelmalika',
      title: 'Malika Patel on LinkedIn',
      displayMode: 'alwaysIcon',
      icon: 'i-uil-linkedin-alt',
      iconSolid: 'i-solid-linkedin-alt',
    },
  ],
  navBarLayout: {
    left: [],
    right: ['internalNavs', 'hr', 'socialLinks', 'themeButton'],
    mergeOnMobile: true,
  },
  tabbedLayoutTabs: [
    { title: 'Changelog', path: '/changelog' },
    { title: 'AstroBlog', path: '/feeds' },
    { title: 'AstroStreams', path: '/streams' },
  ],
  postView: {
    postMetaStyle: 'minimal',
    useCoverAltAsCaption: true,
  },
  groupView: {
    maxGroupColumns: 3,
    showGroupItemColorOnHover: true,
  },
  githubView: {
    monorepos: [
      'withastro/astro',
      'withastro/starlight',
      'lin-stephanie/astro-loaders',
    ],
    mainLogoOverrides: [
      [/starlight/, 'https://starlight.astro.build/favicon.svg'],
    ],
    subLogoMatches: [
      [/theme/, 'i-unjs-theme-colors'],
      [/github/, 'https://github.githubassets.com/favicons/favicon.svg'],
      [/tweet/, 'i-prime-twitter'],
      [/ins/, 'i-skill-icons-instagram'],
      [/bluesky/, 'i-logos-bluesky'],
    ],
  },
  externalLink: {
    newTab: false,
    cursorType: '',
    showNewTabIcon: false,
  },
}

/**
 * Globally controls whether to enable special features:
 *  - Set to `false` or `[false, {...}]` to disable the feature.
 *  - Set to `[true, {...}]` to enable and configure the feature.
 */
export const FEATURES: Features = {
  slideEnterAnim: [true, { enterStep: 80 }],
  ogImage: [
    true,
    {
      authorOrBrand: `${SITE.title}`,
      fallbackTitle: `${SITE.description}`,
      fallbackBgType: 'plum',
      collections: [{ collection: 'projects', pathnamePrefix: '/projects' }],
    },
  ],
  toc: [
    true,
    {
      minHeadingLevel: 2,
      maxHeadingLevel: 4,
      displayPosition: 'right',
      displayMode: 'content',
    },
  ],
  share: [
    false,
    {
      twitter: [true, ''],
      bluesky: [true, ''],
      mastodon: false,
      facebook: false,
      pinterest: false,
      reddit: false,
      telegram: false,
      whatsapp: false,
      email: false,
    },
  ],
  // Comments are off. To use them, configure your own repo at https://giscus.app
  giscus: false,
  tag: [
    true,
    {
      displayPosition: 'right',
      displayMode: 'content',
      filterMode: 'AND',
    },
  ],
}
