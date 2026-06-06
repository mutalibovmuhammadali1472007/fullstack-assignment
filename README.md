# CareTrack MRMS

CareTrack Clinic — система управления медицинскими записями (MRMS).

## Быстрый старт

Убедитесь, что Node.js установлен (рекомендуется 16+).

Установите зависимости и запустите сервер:

```bash
npm install
npm start
```

Откройте в браузере http://localhost:3000 (или порт, указанный в `server.js`).

## Что включено

- `server.js` — основной сервер (Express).
- `public/` — статические файлы фронтенда (`index.html`, `app.js`, `styles.css`).
- `data/db.json` — пример локальной базы данных.

## Подготовка и пуш в GitHub

Создайте репозиторий на GitHub и выполните:

```bash
git remote add origin https://github.com/<your-github-username>/caretrack-mrms.git
git branch -M main
git push -u origin main
```

Или используйте GitHub CLI:

```bash
gh repo create <your-github-username>/caretrack-mrms --public --source=. --remote=origin
gh repo push --set-upstream origin main
```

## Лицензия

Проект лицензирован под MIT. Замените при необходимости.
