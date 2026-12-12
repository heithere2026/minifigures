# 識行路嘅公仔

一個細細嘅網頁：揀顏色、速度、步幅、方向同片長，即時睇公仔行路，再導出**透明底**動畫。

全部喺瀏覽器入面畫同導出，唔使伺服器，放上 GitHub Pages 就用得。

## 可以導出咩格式

| 格式 | 用途 |
|---|---|
| WebM | 帶透明度嘅影片，網頁同 Chrome / Edge 播得（導出要用電腦版 Chrome 或 Edge） |
| GIF | 邊度都開到；GIF 唔支援半透明，可以揀「溶入」某隻背景色令邊位順啲 |
| APNG | 透明邊最順滑，網頁用 |
| PNG 逐格 ZIP | 每格一張 PNG，After Effects、Premiere 等可以當圖片序列匯入 |

## 點樣放上 GitHub Pages

1. 喺 GitHub 開一個新 repository（例如 `walking-figure`），揀 Public。
2. 撳 **Add file → Upload files**，將呢個資料夾入面**所有嘢**（`index.html`、`app.js`、`figure.js`、`lib` 資料夾、`README.md`）拖入去，再撳 **Commit changes**。
   - `index.html` 一定要喺 repository 最頂層，唔好放入另一個資料夾入面。
3. 去 **Settings → Pages**。
4. 喺 **Build and deployment** 下面，Source 揀 **Deploy from a branch**，Branch 揀 **main**、資料夾揀 **/(root)**，撳 **Save**。
5. 等一至兩分鐘，頁面上面會顯示網址，通常係 `https://你嘅帳戶名.github.io/walking-figure/`。

## 喺自己電腦試

直接雙擊 `index.html` 唔得（瀏覽器唔准咁樣載入 JavaScript 模組）。喺呢個資料夾開 Terminal，打：

```
python3 -m http.server 8000
```

再開 http://localhost:8000 就得。

## 檔案

- `index.html`：頁面同樣式
- `figure.js`：畫公仔同行路動作（想改公仔外形就改呢度）
- `app.js`：控制同導出
- `lib/`：導出用嘅程式庫（授權見 `lib/LICENSES.txt`）
