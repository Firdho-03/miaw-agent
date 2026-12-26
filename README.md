# MIAW agent — local setup

MIAW agent is a local-first student workspace. It runs in the browser. It does not need a server or an account.

## Requirements

- Node.js 20.19 or newer (Node.js 22.12 or newer is also fine)
- npm

## Run the app

1. Unzip this folder.
2. Open a terminal in the folder.
3. Install the packages:

   ```bash
   npm install
   ```

4. Start the app:

   ```bash
   npm run dev
   ```

5. Open `http://localhost:3000` in your browser.

## Run the built version

The `dist` folder contains a ready build. To serve it:

```bash
npm install
npm run preview
```

Then open `http://localhost:3000`.

## Build from source

```bash
npm run build
```

## Deploy to GitHub Pages

The repo includes a ready GitHub Actions workflow: `.github/workflows/deploy.yml`. It builds the app and publishes `dist` to GitHub Pages on each push to `main`.

1. Push the repo to GitHub.
2. In the repo, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. (Optional) To let Ask AI work for everyone, add the shared keys in **Settings → Secrets and variables → Actions**: `VITE_AI_KEY_GEMINI`, `VITE_AI_KEY_GROQ`, and `VITE_AI_KEY_OPENROUTER`. The build writes them into the public page code, so use free-tier keys or keys with a spending limit. Without these secrets, Ask AI still works when a student pastes an own key.
4. Open **Actions** and wait for **Deploy to GitHub Pages** to finish. The site link is in the workflow output and in **Settings → Pages**.

The build uses relative paths, so it also works on any static host or in a subfolder. Routes use `#/…`, so no server rewrite rules are needed.

If your default branch is not `main`, change the branch name in `.github/workflows/deploy.yml`.

## Turn on Ask AI (optional)

Ask AI lets a student upload a module and ask AI to make a study document, a summary, or a slide deck. The student can also ask AI to rewrite, shorten, expand, or translate existing text into a new document. It is optional. Without a key, the rest of the app works as before.

- **Shared key**: name the secrets exactly `VITE_AI_KEY_GEMINI`, `VITE_AI_KEY_GROQ`, and `VITE_AI_KEY_OPENROUTER`. For a local `.env.local` file, copy `.env.example` and fill in these names. Then restart the dev server or rebuild. The names are exact: the app reads no other secret names. The browser sends this key with each request, so anyone can find it in the page code. Use a free-tier key or a key with a spending limit.
- **Own key**: each student can paste a personal key in **Developer controls → AI assistant**. It stays in their browser.

Ask AI tries providers in the order shown in Developer controls. If one has no key, is rate-limited, or fails, the next one is used. Google Gemini uses `gemini-3.5-flash-lite` by default. In the Ask AI dialog, a student can also pick one provider for a single request, and then pick the model for that request from the provider presets or the loaded model list. If a request fails, the text is kept, and a **Try next provider** button runs it on the next ready provider. In Developer controls, **Test key** sends a small test request to check a key and model.

Shared keys have a soft limit of 20 AI requests per browser each day. Own keys are not limited. The count stays in the browser and resets on a new day. The dialog shows how many shared requests are left today. Clearing the site data also clears the count.

AI reads the first 60,000 characters of a module. When a module is longer, the dialog says how many characters will not be sent, and asks before it sends the first 60,000 characters.

**Local retrieval (RAG).** For a document, summary, or slide deck, a Focus turns on retrieval. When the module is longer than 14,000 characters and the Focus box has text, the browser splits the module into small parts, scores each part by the focus words with a local word search, and sends only the best parts that fit about 14,000 characters. The preview says how many parts AI read out of the whole module. This runs in the browser, so it needs no extra key and no server. Rework actions (rewrite, shorten, expand, translate) still use the first 60,000 characters.

**Pick from my library.** A student can also use an existing document, slide deck, or saved reading as the module, without uploading it again. The library picker is next to **Upload a module** in the Ask AI dialog. In Reader, each saved reading also has an **Ask AI** button. It opens Ask AI with that reading as the module. When a file is open in Reader, the **Ask AI** buttons use that file as the module.

While AI writes, the reply shows in the dialog as it arrives, with a word count. For a slide deck, the dialog counts the slides drafted so far. **Cancel** stops the request and keeps the module text.

When AI answers, the result shows first as a preview and is not saved yet. The preview says that AI can be wrong and asks the student to check facts, numbers, names, and quotes before use. The student can check it, then choose **Save**, **Try again**, or **Discard**. If the dialog is closed without saving, the text and the preview come back the next time Ask AI opens with no module loaded.

Documents and decks made by AI show a **Made with AI** label. The text goes to the AI provider only when the student clicks **Generate**.

## Your data

Your documents, decks, tasks, and settings stay in this browser on this computer. They are not sent to an outside service. Ask AI sends the module text to the chosen AI provider only when you click Generate. Do not clear the browser data for this site if you want to keep your work.

Home shows a gentle reminder to export a backup until you make one, and again after 14 days. Choose **Later** to hide it for 7 days. A backup file is private and holds your documents, decks, tasks, saved readings, and settings. **Export backup** and **Restore backup** are in **Developer controls → Backup & restore**.

## Main sections

- **Home**: overview and quick links.
- **Search**: at the top of the menu. Find documents, decks, readings, and assignments in one place.
- **Assignments & Planner**: one list for deadlines, tasks, and linked documents, readings, and decks, with a focus timer and calendar or spreadsheet export.
- **Documents & Slides**: one place to write and format documents and to build and export slide decks.
- **AI Chat**: chat with Gemini, GPT, and other AI providers that you set up.
- **Reader & Convert**: read files, convert them, and send quotes to a document.
- **Developer controls**: set AI providers, keys, and models, choose slide defaults, and export or restore backups.
- Use the menu button at the top of the sidebar to hide the menu. Choose the button at the top left to show it again.
