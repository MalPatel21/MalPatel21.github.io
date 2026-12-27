import { glob, file } from 'astro/loaders'
import { defineCollection } from 'astro:content'

import type { Loader } from 'astro/loaders'

import { feedLoader } from '@ascorbic/feed-loader'
import { githubReleasesLoader } from 'astro-loader-github-releases'
import { githubPrsLoader } from 'astro-loader-github-prs'
import { blueskyPostsLoader } from 'astro-loader-bluesky-posts'

import {
  pageSchema,
  postSchema,
  projectSchema,
  smallerBuildSchema,
  streamSchema,
  photoSchema,
} from '~/schema'

/**
 * Keeps a remote loader's types but skips its network requests, because the
 * pages using it are hidden. Unwrap a loader when restoring its page.
 */
const disabled = <T extends Loader>(loader: T): T => ({
  ...loader,
  load: async ({ store }: Parameters<Loader['load']>[0]) => store.clear(),
})

const pages = defineCollection({
  loader: glob({
    base: './src/pages',
    pattern: ['**/*.mdx', '!_hidden/**'],
  }),
  schema: pageSchema,
})

const home = defineCollection({
  loader: glob({ base: './src/content/home', pattern: 'index.{md,mdx}' }),
})

const interests = defineCollection({
  loader: glob({ base: './src/content/interests', pattern: 'index.{md,mdx}' }),
})

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/[^_]*.{md,mdx}' }),
  schema: postSchema,
})

const projects = defineCollection({
  loader: glob({
    base: './src/content/projects',
    pattern: '**/[^_]*.{md,mdx}',
  }),
  schema: projectSchema,
})

const smallerBuilds = defineCollection({
  loader: file('./src/content/smaller-builds.json'),
  schema: smallerBuildSchema,
})

const releases = defineCollection({
  loader: disabled(
    githubReleasesLoader({
      mode: 'repoList',
      repos: [
        'withastro/astro',
        'withastro/starlight',
        'lin-stephanie/astro-loaders',
        'lin-stephanie/astro-antfustyle-theme',
      ],
      monthsBack: 2,
      entryReturnType: 'byRelease',
      clearStore: true,
    })
  ),
})

const prs = defineCollection({
  loader: disabled(
    githubPrsLoader({
      search:
        'repo:withastro/astro repo:withastro/starlight repo:lin-stephanie/astro-antfustyle-theme',
      monthsBack: 1,
      clearStore: true,
    })
  ),
})

const highlights = defineCollection({
  loader: disabled(
    blueskyPostsLoader({
      uris: [
        'at://did:plc:6kf6jxl44h34mprhykvqljcx/app.bsky.feed.post/3lifesehhok27',
        'at://did:plc:iwhvwluesbbqtslwwdzgiize/app.bsky.feed.post/3lh3aonbqes2y',
        'at://did:plc:6kf6jxl44h34mprhykvqljcx/app.bsky.feed.post/3lfwu3pka2c2j',
        'at://did:plc:6kf6jxl44h34mprhykvqljcx/app.bsky.feed.post/3lfsayyhu4c2j',
        'at://did:plc:6kf6jxl44h34mprhykvqljcx/app.bsky.feed.post/3lf3iyptedc2e',
        'at://did:plc:6kf6jxl44h34mprhykvqljcx/app.bsky.feed.post/3lcv2yftszs2z',
        'at://did:plc:6kf6jxl44h34mprhykvqljcx/app.bsky.feed.post/3lcl5ndm52c2s',
        'at://did:plc:6kf6jxl44h34mprhykvqljcx/app.bsky.feed.post/3lcdimk36e226',
        'at://did:plc:6kf6jxl44h34mprhykvqljcx/app.bsky.feed.post/3lbkb6hizhk2f',
        'at://did:plc:oky5czdrnfjpqslsw2a5iclo/app.bsky.feed.post/3lbd2eaura22r',
        'at://did:plc:oky5czdrnfjpqslsw2a5iclo/app.bsky.feed.post/3lbayyemhzs2v',
        'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.post/3larljiyi7s2v',
      ],
      newlineHandling: 'paragraph',
      fetchThread: true,
      threadDepth: 4,
      fetchOnlyAuthorReplies: true,
    })
  ),
})

const photos = defineCollection({
  loader: file('src/content/photos/data.json'),
  schema: photoSchema,
})

const shorts = defineCollection({
  loader: glob({ base: './src/content/shorts', pattern: '**/[^_]*.{md,mdx}' }),
  schema: postSchema,
})

const changelog = defineCollection({
  loader: glob({
    base: './src/content/changelog',
    pattern: '**/[^_]*.{md,mdx}',
  }),
  schema: postSchema,
})

const streams = defineCollection({
  loader: file('./src/content/streams/data.json'),
  schema: streamSchema,
})

const feeds = defineCollection({
  loader: disabled(
    feedLoader({
      url: 'https://astro.build/rss.xml',
    })
  ),
})

export const collections = {
  pages,
  home,
  interests,
  blog,
  projects,
  smallerBuilds,
  releases,
  prs,
  highlights,
  photos,
  shorts,
  changelog,
  streams,
  feeds,
}
