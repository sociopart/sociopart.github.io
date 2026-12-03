# sociopart.com

## Запуск

```
npm install
npm run dev        # http://127.0.0.1:4321/
npm run build      # dist/
npm run preview
npm run format     # prettier
```

То же самое через `make dev`, `make build`, `make check` и т.д. (`make help`).

## Деплой

Push в `main` запускает `.github/workflows/deploy.yml`, который собирает сайт и выкладывает его на GitHub Pages.
В настройках репозитория Pages → Source должен стоять GitHub Actions, домен берётся из `public/CNAME`.

## Где что лежит

- `src/pages/[...lang]/` — страницы. `[...lang]` пустой для русского и `en` для английского.
- `src/i18n/` — тексты интерфейса, `ru.ts` и `en.ts`.
- `src/data.ts` — карточки проектов, интересов и контактов (ссылки, картинки, значки). Тексты карточек в `i18n`, связь по `id`.
- `src/content/blog/<lang>/` — посты. `_template.md` — заготовка.
- `src/components/`, `src/layouts/` — разметка. `src/styles/` — css: `site.css` общее, `earth.css` фон с планетой, `landing.css` главная, `post.css` статья, `fonts.css` шрифты. `src/scripts/` — js для страницы и планета на three.js.
- `src/assets/` — шрифты, текстуры планеты (webp 2048), кнопки 88×31, логотип, фото. Vite хэширует их и кладёт в `dist/_astro/`.
- `public/` — отдаётся как есть: CNAME, демо `earth/`, оригиналы текстур в `earth/img/`; всё из `public/` доступно и по `/public/…`.

## Новый пост

Скопировать `src/content/blog/_template.md` в `src/content/blog/ru/<дата>-<slug>.md`, заполнить шапку, убрать `draft: true`.
Имя файла становится адресом `/blog/<имя>/`. Файл с тем же именем в `en/` будет английской версией.

Тема (тёмная/светлая) хранится в localStorage, цвета в `src/styles/global.css`.
Счётчик посетителей в футере работает через abacus.jasoncameron.dev.
