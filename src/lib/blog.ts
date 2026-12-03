import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import { LANGS, langParam, localePath, t, type Lang } from '../i18n';

export type Post = CollectionEntry<'blog'>;

export const postLang = (post: Post): Lang => post.id.split('/')[0] as Lang;
export const slugOf = (post: Post): string => post.id.split('/').slice(1).join('/');
export const postPath = (post: Post): string => localePath(postLang(post), `/blog/${slugOf(post)}/`);
export const tagPath = (lang: Lang, tag: string): string => localePath(lang, `/blog/tag/${tag}/`);
export async function getPosts(lang: Lang): Promise<Post[]> {
  const all = await getCollection('blog', (p) => postLang(p) === lang && (import.meta.env.DEV || !p.data.draft));
  return all.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}
export async function translationOf(post: Post, lang: Lang): Promise<Post | undefined> {
  return (await getPosts(lang)).find((p) => slugOf(p) === slugOf(post));
}

export const readingTime = (body = '') => Math.max(1, Math.round(body.split(/\s+/).length / 180));

export const isNew = (d: Date) => Date.now() - d.getTime() < 30 * 864e5;

export const tagCounts = (posts: Post[]) => {
  const m = new Map<string, number>();
  for (const p of posts) for (const tag of p.data.tags) m.set(tag, (m.get(tag) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
};
export async function postPaths() {
  const out = [];
  for (const lang of LANGS) {
    const posts = await getPosts(lang);
    for (const [i, post] of posts.entries()) {
      out.push({
        params: { lang: langParam(lang), slug: slugOf(post) },
        props: { lang, post, newer: posts[i - 1] ?? null, older: posts[i + 1] ?? null },
      });
    }
  }
  return out;
}
export async function tagPaths() {
  const out = [];
  for (const lang of LANGS) {
    const posts = await getPosts(lang);
    const all = tagCounts(posts);
    for (const [tag] of all) {
      out.push({
        params: { lang: langParam(lang), tag },
        props: { lang, tag, posts: posts.filter((p) => p.data.tags.includes(tag)), all },
      });
    }
  }
  return out;
}
export async function feed(lang: Lang, context: APIContext) {
  const d = t(lang).blog;
  const posts = await getPosts(lang);
  return rss({
    title: d.rssTitle,
    description: d.rssDescription,
    site: context.site ?? 'https://sociopart.com',
    items: posts.map((p) => ({
      title: p.data.title,
      description: p.data.description,
      pubDate: p.data.date,
      link: postPath(p),
      categories: p.data.tags,
    })),
    customData: `<language>${lang}</language>`,
  });
}
