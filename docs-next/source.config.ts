import { defineDocs, defineConfig } from 'fumadocs-mdx/config';
import { transformerTwoslash } from 'fumadocs-twoslash';
import { rehypeCodeDefaultOptions } from 'fumadocs-core/mdx-plugins';
import { remarkDocLinks } from './lib/remark-doc-links.mjs';

export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    // expose processed Markdown per page → powers llms.txt / llms-full.txt / raw .md
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
});

export default defineConfig({
  mdxOptions: {
    // Resolve stable `doc:<id>` cross-references to real routes at build time (throws on
    // an unknown id). Keeps internal links immune to taxonomy/folder moves. See
    // lib/remark-doc-links.mjs + lib/doc-ids.mjs.
    remarkPlugins: [remarkDocLinks],
    rehypeCodeOptions: {
      ...rehypeCodeDefaultOptions,
      // The two themes are drawn for GitHub's own white and near-black pages. On this
      // site's code panels four of their colours read below 4.5:1, so each is moved
      // just far enough to pass; every other colour is the theme's own.
      colorReplacements: {
        'github-light': { '#d73a49': '#cf3040', '#e36209': '#b84e07', '#22863a': '#1f7d36' },
        'github-dark': { '#6a737d': '#7d8791' },
      },
      // Twoslash compile-checks any ```ts twoslash block at build time, against the
      // real hcifootprint types (resolved via the local file:.. dep — the library must
      // be built first so dist/*.d.ts exists). A guide snippet that uses a renamed or
      // removed API fails the build — anti-drift for hand-written code.
      transformers: [
        ...(rehypeCodeDefaultOptions.transformers ?? []),
        transformerTwoslash(),
      ],
    },
  },
});
