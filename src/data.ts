import type { Dict } from './i18n';

export interface Project {
  id: keyof Dict['projects']['items'];
  href: string;
  image: string;
  tags: string[];
  year: string | number;
  isNew?: boolean;
  external?: boolean;
}

export const projects: Project[] = [];

export interface Interest {
  id: keyof Dict['interests']['items'];
  icon: string;
}

export const interests: Interest[] = [
  { id: 'one', icon: '>_' },
  { id: 'two', icon: '[▶]' },
  { id: 'three', icon: '◢◤' },
  { id: 'four', icon: '>_' },
];

export interface Contact {
  id: keyof Dict['contact']['items'];
  icon: 'i-gh' | 'i-tg' | 'i-rss' | 'i-cv' | 'i-mail';
  href: string;
  external?: boolean;
}

export const contacts: Contact[] = [
  { id: 'github', icon: 'i-gh', href: 'https://github.com/sociopart', external: true },
  { id: 'telegram', icon: 'i-tg', href: '#' },
  // { id: 'resume', icon: 'i-cv', href: '#' },
];
