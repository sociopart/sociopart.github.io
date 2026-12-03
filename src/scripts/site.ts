const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Feature {
  start(): void;
}

// Подсветка текущего раздела в табах, боковом индексе и мобильном меню.
class ActiveSection implements Feature {
  private readonly sections = [...document.querySelectorAll<HTMLElement>('main section[id]')];
  private readonly links = [...document.querySelectorAll<HTMLAnchorElement>('.sidenav a, .tabs .tab, .mnav__link')];

  start(): void {
    if (!this.sections.length) return;
    const update = () => this.update();
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    update();
  }

  private current(): string {
    const line = scrollY + innerHeight * 0.38;
    let current = this.sections[0].id;
    for (const section of this.sections) {
      if (section.getBoundingClientRect().top + scrollY <= line) current = section.id;
    }
    const atBottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    return atBottom ? this.sections[this.sections.length - 1].id : current;
  }

  private update(): void {
    const current = this.current();
    for (const link of this.links) {
      const active = link.getAttribute('href') === '#' + current;
      link.classList.toggle(link.classList.contains('tab') ? 'tab--active' : 'on', active);
    }
  }
}

class CursorGlow implements Feature {
  private readonly glow = document.querySelector<HTMLElement>('.glow-cursor');
  private x = innerWidth / 2;
  private y = innerHeight / 2;
  private targetX = this.x;
  private targetY = this.y;

  start(): void {
    if (!this.glow || reduceMotion || !matchMedia('(hover:hover)').matches) return;
    addEventListener(
      'pointermove',
      (e) => {
        this.targetX = e.clientX;
        this.targetY = e.clientY;
      },
      { passive: true }
    );
    this.follow();
  }

  private follow = (): void => {
    this.x += (this.targetX - this.x) * 0.12;
    this.y += (this.targetY - this.y) * 0.12;
    this.glow!.style.transform = `translate(${this.x}px,${this.y}px)`;
    requestAnimationFrame(this.follow);
  };
}

// Счётчик на abacus.jasoncameron.dev: первый просмотр за сессию делает hit, остальные get.
class VisitorCounter implements Feature {
  private static readonly URL = 'https://abacus.jasoncameron.dev';
  private static readonly SESSION_FLAG = 'sociopart:counted';
  private readonly counter = document.getElementById('visits');

  start(): void {
    if (!this.counter) return;
    const action = this.countedThisSession() ? 'get' : 'hit';
    fetch(`${VisitorCounter.URL}/${action}/sociopart-com/visits`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then(({ value }: { value: number }) => this.render(value))
      .catch((err) => console.warn('visitor counter unavailable:', err));
  }

  private countedThisSession(): boolean {
    try {
      return sessionStorage.getItem(VisitorCounter.SESSION_FLAG) === '1';
    } catch {
      return false;
    }
  }

  private render(value: number): void {
    const el = this.counter!;
    const digits = String(value).padStart(6, '0').slice(-6);
    el.querySelectorAll('i').forEach((cell, i) => (cell.textContent = digits[i]));
    el.title = `${el.dataset.label ?? 'visitors'}: ${value}`;
    try {
      sessionStorage.setItem(VisitorCounter.SESSION_FLAG, '1');
    } catch {}
  }
}

type Theme = 'light' | 'dark';

// Тема хранится в localStorage; до первого нажатия берётся системная.
// Стартовое значение до отрисовки выставляет инлайн-скрипт в Base.astro.
class ThemeToggle implements Feature {
  private static readonly KEY = 'sociopart:theme';
  private readonly media = matchMedia('(prefers-color-scheme: light)');

  start(): void {
    const buttons = document.querySelectorAll('[data-theme-toggle]');
    if (!buttons.length) return;
    buttons.forEach((b) =>
      b.addEventListener('click', () => this.choose(this.current() === 'light' ? 'dark' : 'light'))
    );
    this.media.addEventListener('change', (e) => {
      if (!this.saved()) this.apply(e.matches ? 'light' : 'dark');
    });
    this.apply(this.current());
  }

  private current(): Theme {
    return root.dataset.theme === 'light' ? 'light' : 'dark';
  }

  private saved(): Theme | null {
    try {
      const v = localStorage.getItem(ThemeToggle.KEY);
      return v === 'light' || v === 'dark' ? v : null;
    } catch {
      return null;
    }
  }

  private choose(theme: Theme): void {
    try {
      localStorage.setItem(ThemeToggle.KEY, theme);
    } catch {}
    // плавное перетекание палитры, где браузер умеет
    if (reduceMotion || !document.startViewTransition) this.apply(theme);
    else document.startViewTransition(() => this.apply(theme)).ready.catch(() => {}); // в скрытой вкладке переход отменяется
  }

  private apply(theme: Theme): void {
    root.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'light' ? '#f1f1ee' : '#0a0a0b');
  }
}

class App {
  private readonly features: Feature[] = [
    new ActiveSection(),
    new CursorGlow(),
    new VisitorCounter(),
    new ThemeToggle(),
  ];

  run(): void {
    for (const feature of this.features) feature.start();
  }
}

new App().run();
