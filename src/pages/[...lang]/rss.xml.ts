import type { APIContext } from 'astro';
import { feed } from '../../lib/blog';
import { langFromParams, langPaths } from '../../i18n';

export const getStaticPaths = () => langPaths();

export const GET = (context: APIContext) => feed(langFromParams(context.params), context);
