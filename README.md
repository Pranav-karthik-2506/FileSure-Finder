# FileSure Finder
Search 600 fictional Indian company records by name, previous name or CIN, with state and status filters.

## Run locally
    python3 -m http.server 8000
Then open http://localhost:8000. Opening index.html directly will not load the data.

## Search behaviour
- CIN: full or partial, never fuzzy.
- Swapped letters count as one typo. A wrong first letter is forgiven only when nothing else matches.
- Typing shows up to 8 suggestions that match the start of any word, including previous names.
- Enter lists all matches, plus close spellings (Fuse.js, checked word by word).
- Order: exact, name prefix, later word, previous name, close spelling. A chosen sort overrides it.
- Filters apply before paging (15 per page).

## Stack
HTML, CSS, JavaScript, Bootstrap 5, Fuse.js 7. No backend or sign-in.

## AI chats
Unedited conversations go in `ai-chats/`.

## Project layout
```text
filesure-finder/
├── ai-chats/
├── assets/
│   └── images/
│       ├── building.png
│       └── companies-not-found.png
├── css/
│   └── style.css
├── data/
│   └── companies.json
├── js/
│   ├── app.js
│   ├── company.js
│   ├── dropdown.js
│   ├── filters.js
│   ├── search.js
│   ├── site.js
│   └── vendor/
│       ├── FUSE-LICENSE.txt
│       └── fuse.min.mjs
├── company.html
├── index.html
├── package.json
├── package-lock.json
└── README.md
```

`company.js`, `dropdown.js`, and `site.js` are kept because the profile page, accessible filter menus, and shared navigation/theme require them. The supplied `company.png` was not present in the project, so no new or duplicate image was added. The existing no-results image is now named `companies-not-found.png`.

## With Node.js
    npm install
    npm start

## Deploy
Static site, no build step. Publish the repository root on GitHub Pages, Netlify or Vercel.
