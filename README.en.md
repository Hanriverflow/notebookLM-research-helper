English | [한국어](README.md)

# Research Pocket (리서치 포켓)

**Collect YouTube videos in one go, and export your notebook sources as a single file — all from a browser side panel.**

To add YouTube videos as sources in NotebookLM (Gemini Notebook), you normally copy and paste each link one at a time. And once your sources pile up in a notebook, there's no easy way to export their text as one file for another AI chat or for Obsidian. Research Pocket handles both jobs from a single side panel in Chrome or Edge.

No API key, no server, nothing extra to install. Load the extension folder and it's ready to use.

> **Note:** The extension's interface is in Korean only. This guide quotes each button label in Korean, followed by an English translation in parentheses.

## Features

### Collect videos (영상 모으기)

- Collects videos from YouTube search results, a channel's Videos tab, playlists, and regular video pages. List pages are scrolled automatically while collecting. Shorts are skipped.
- Pick the videos you want and click **링크 복사하고 노트북 열기** (Copy links and open notebook) — the links are copied and your notebook opens.
- You can also paste video links in by hand.
- Search your collected videos by title, channel, or URL.
- Delete selected videos, and undo a deletion within 5 minutes.
- Open as many panels as you like — they all share the same list. Adding, selecting, or deleting in one panel shows up in the others.
- The list holds up to 500 videos.

### Save sources (자료 저장)

- Choose one of the notebooks open in the current window and load its sources.
- Extract the text of the sources you select, then save it as a `.md` file or copy it to the clipboard.
- If only some sources came through, retry just the ones that failed or didn't finish.
- If a refresh fails, the text you already had is kept, and both the screen and the file note that it's the earlier text and when it was extracted.
- Items that couldn't be retrieved are listed separately as missing. You can save a report of the missing items even if no text was extracted.
- If you hit a request limit, the remaining extractions stop and the panel tells you when you can try again.

### Continue in another AI (다른 AI에서 이어쓰기; added in 1.2.0)

- **리포트용** (For a report): Copy analysis notes and selected evidence to write a report.
- **공유 페이지용** (For a share page): Copy one reviewed article to turn it into a single shareable page.

Both flows only copy text for you to paste. The extension doesn't open an AI site, generate a report or page, send anything, or publish it.

## Screenshots

| Collect videos | Save sources |
| --- | --- |
| ![Collect videos panel](qa/videos-preview.png) | ![Save sources panel](qa/panel-preview.png) |
| Sample data | Sample data (from 1.0; some labels have changed, and the writing workflow isn't shown) |

## Installation

Research Pocket is not on the Chrome Web Store. You install it yourself in developer mode, and **it does not update automatically.**

**Requirements**: desktop Chrome 116 or later, or Chromium-based Edge

### Install from a release (recommended)

1. Download `research-pocket-1.2.0.zip` from [Releases](https://github.com/Hanriverflow/notebookLM-research-helper/releases/latest) and unzip it.
2. Type `chrome://extensions` in the address bar. In Edge, use `edge://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked**.
5. Select the **`research-pocket/extension`** folder inside the unzipped folder — the one that contains `manifest.json`.
6. Click the puzzle icon next to the address bar and pin Research Pocket. Clicking its icon now opens the side panel.

### Install with git

```powershell
git clone --branch v1.2.0 https://github.com/Hanriverflow/notebookLM-research-helper.git
```

Follow steps 2–4 above, then in step 5 select the repository's `extension` folder.

### Updating

Check the [Releases](https://github.com/Hanriverflow/notebookLM-research-helper/releases/latest) page for new versions. If you installed from a release ZIP, replace the folder with the new version. If you used git, run `git fetch --tags origin` in the repository, then run `git switch --detach <new-release-tag>` with the new tag from Releases. Finally, click the reload (↻) button on the extension's card in `chrome://extensions`.

If you delete or move the folder, the extension disappears too, so keep it somewhere permanent.

## How to use

### 1. Add YouTube videos to a notebook

1. On YouTube, run a search or open a channel's Videos tab or a playlist.
2. Click the Research Pocket icon to open the panel, then under **01 영상 모으기** (Collect videos) click **이 탭에서 영상 모으기** (Collect videos from this tab).
3. Select the videos you want and click **링크 복사하고 노트북 열기** (Copy links and open notebook).
4. In your notebook, open **Add source → Website** and paste with `Ctrl+V`.

### 2. Save notebook sources to a file

1. Open a notebook whose sources have finished importing.
2. In the panel, under **02 자료 저장** (Save sources), choose a notebook in the current window and click **선택한 노트북의 소스 불러오기** (Load sources from the selected notebook).
3. Select the sources you need and click **선택한 자료 최신 본문 추출** (Extract latest text of selected sources). If some are missing, click **실패·미완료 자료 재시도** (Retry failed or unfinished sources).
4. Download with **.md 파일 저장** (Save .md file), or use **본문 복사** (Copy text) instead.

Notebook text disappears when you close the panel, so save it to a file as soon as extraction finishes.

### 3. Continue in another AI

Go to **자료 저장** (Save sources) → **다른 AI에서 이어쓰기** (Continue in another AI) → **이어쓰기 입력 열기** (Open writing inputs) and choose a purpose. After copying, paste the text into the AI tool yourself.

#### 리포트용 (For a report): Copy analysis notes to write a report

1. Load the current notebook's sources, select the ones you need, and extract their text. Any source type is eligible, but at least one selected source must have nonblank text from a successful extraction, even if it is older. Notes alone are not enough.
2. In **리포트용**, optionally paste a NotebookLM answer, questions, or notes. Click **리포트용 텍스트 복사** (Copy report text) for writing instructions, the outline, any notes you entered, and a numbered source list with the evidence text. Existing citation numbers in your notes are not rewritten.
3. Source entries are marked **Latest / Earlier / No text**. Earlier text includes its extraction time and the failed or interrupted refresh. Rows the extension couldn't read are counted separately. Unchecked sources are left out.

The default outline is **one-line conclusion → comparison of claims by video → evidence and sources → points to verify**. Use **양식 저장** (Save template) to save or replace one template in this browser profile and select **내 양식으로 복사** (Copy with my template) to use it. Open panels share the last saved version. Typing without saving or attempting to save a blank edit leaves it unchanged. **양식 삭제** (Delete template) returns you to the default.

#### 공유 페이지용 (For a share page): Turn a reviewed article into one page

1. In **공유 페이지용**, paste a report you have reviewed. Blank text cannot be copied, but neither extracted text nor video links are required.
2. Click **공유 페이지용 텍스트 복사** (Copy share-page text) for a request to draft one page, your pasted article, and any valid original links and titles from selected videos in the current notebook. Each video appears at most once. Captions, other source text, analysis notes, your template, and notebook details are not attached automatically.
   Use standard watch links (`youtube.com/watch?v=…`) or short links (`youtu.be/…`). URLs in `/shorts/…` or `/live/…` form are not appended automatically.

The article you paste is passed through unchanged. Check it for private information before sharing; the extension does not filter it. Copying is not publishing.

If copying or checking the notebook connection fails, the inputs are kept so you can retry. If the notebook or a detectable account changes, the extension cancels the copy and clears both drafts and the old notebook's evidence from this workflow. It does not clear anything you already copied.

## Privacy and permissions

| Permission | Used for |
| --- | --- |
| `sidePanel` | Showing the browser side panel |
| `scripting` | Running the action you clicked on the YouTube or notebook tab |
| `storage` | Keeping your video list, selections, and one explicitly saved template in the browser's local storage |
| `clipboardWrite` | Copying links, source text, or writing text when you click the corresponding copy button |

| Site accessed | Used for |
| --- | --- |
| `www.youtube.com` | Collecting video lists |
| `notebook.google.com` | Reading notebook sources and text |
| `notebooklm.google.com` | Reading notebook sources and text |

- No analytics servers, no tracking, no remote scripts.
- Notebook text is requested only from inside the Google notebook page you have open, using that page's existing sign-in. Your sign-in details are never copied into the extension's storage.
- The only kind of network request the extension makes itself goes to the `batchexecute` endpoint on the same address as the notebook page.
- Continuing in another AI adds no domains or permissions. For a connected notebook, the extension reads the notebook and, where available, the account index from the page when it opens the inputs and immediately before either copy. This does not re-extract source text or make network requests, and it cannot detect every account change.
- Only the video list and saved template stay in this browser's local storage. Notebook text and writing drafts live only in the panel's memory and are gone when you close it. Both drafts are kept when you switch purpose without changing the target.
- The extension never adds sources to a notebook automatically, and never edits or deletes existing ones. You add sources yourself in the notebook.

## Caveats

- This is an unofficial extension. It is not made by or affiliated with Google.
- Notebook text extraction relies on Google's private internal requests. If Google changes the service, it may stop working.
- A YouTube video needs captions for its text to be available. Original video, image, and PDF files are not downloaded.
- Auto-scrolling stops after 45 rounds and collects only what the page actually loaded, so you may end up with fewer videos than you aimed for.
- The unpacked 1.2.0 release ZIP was loaded in an isolated Chromium profile to verify extension startup and article-only copy from the panel page. Both copy formats were checked with synthetic data. The toolbar-launched side panel in regular Chrome and Edge, the OS clipboard, and signed-in NotebookLM were not tested. See [VALIDATION.md](VALIDATION.md) (in Korean) for details.

## Feedback

Please report bugs or suggestions in GitHub [Issues](https://github.com/Hanriverflow/notebookLM-research-helper/issues). This is a personal project, so replies may take a while.

## Development

Requires Node.js 20 or later. Neither the runtime nor the tests have external dependencies.

```powershell
npm test          # behavior tests
npm run check     # extension file checks
npm run preview   # preview (http://127.0.0.1:4318)
python tools/build-package.py   # build the release ZIP
```

The verification record is in [VALIDATION.md](VALIDATION.md) (in Korean).

## Credits and license

Built from scratch, following the flow of the two bookmarklets introduced in Oppadu Excel's [Gemini 노트북과 AI로 리서치 자료 정리하기](https://www.oppadu.com/notes/ypyp4efa22/) (Organizing research with Gemini Notebook and AI). Thanks for sharing such a great idea.

Released under the [MIT License](LICENSE).
