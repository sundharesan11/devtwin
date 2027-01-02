import { readFile } from 'node:fs/promises';
import { defineCollection } from 'astro:content';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';
// @ts-expect-error a plain script of the repository, without types
import { releases, REPO_URL } from '../../scripts/release-notes.mjs';

// "What's new" has no file of its own. Its text is the changelog, so a release cannot leave the page behind.
// Long lists of known limits stay folded.
const fold = (body: string) =>
	body.replace(/^### Known limits\n([\s\S]*?)(?=^### |(?![\s\S]))/m, (_, text) => `<details>\n<summary>Known limits</summary>\n\n${text.trim()}\n\n</details>\n\n`);
const INTRO = `Every release, newest first. To get the newest one, follow [Upgrading](${REPO_URL}/blob/main/docs/UPGRADING.md).`;

const files = docsLoader();

export const collections = {
	docs: defineCollection({
		schema: docsSchema(),
		loader: {
			name: 'docs-and-changelog',
			load: async (context) => {
				await files.load(context);
				const changelog = await readFile(new URL('../CHANGELOG.md', context.config.root), 'utf8');
				const body = [INTRO, ...releases(changelog).map((r: { version: string; body: string }) => `## ${r.version}\n\n${fold(r.body)}`)].join('\n\n');
				const id = 'docs/project/whats-new';
				const data = await context.parseData({
					id,
					data: {
						title: "What's new",
						description: 'What each release added, changed and fixed.',
						editUrl: `${REPO_URL}/edit/main/CHANGELOG.md`,
						tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 2 },
					},
				});
				context.store.set({ id, data, body, digest: context.generateDigest(body), rendered: await context.renderMarkdown(body) });
			},
		},
	}),
};
