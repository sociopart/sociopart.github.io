.PHONY: help install dev build preview format check clean deploy

help:
	@echo   make install   - npm install
	@echo   make dev       - dev server at http://127.0.0.1:4321/
	@echo   make build     - build into dist/
	@echo   make preview   - serve dist/
	@echo   make format    - prettier --write
	@echo   make check     - prettier --check + astro check
	@echo   make clean     - remove dist/ and .astro/
	@echo   make deploy    - check + build + git push origin main

install:
	npm install

dev:
	npm run dev

build:
	npm run build

preview: build
	npm run preview -- --host 127.0.0.1

format:
	npm run format

check:
	npm run format:check
	npx astro check

clean:
	node -e "for (const d of ['dist', '.astro']) require('fs').rmSync(d, { recursive: true, force: true })"

deploy: check build
	git push origin main
