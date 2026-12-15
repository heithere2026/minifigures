# 會走路的小人

一個簡單的網頁工具，可即時預覽小人走路的動畫，並匯出可無縫循環的動畫檔案：

- **畫面**：比例（原比例、9:16、4:5、3:4、1:1、4:3、16:9 或自訂）、清晰度（720p、1080p、2K、4K）
- **背景**：透明、純色、漸層或上載圖片，並可加上腳下陰影；背景會一併匯出
- **人物**：1 至 20 人，可選一字排開、前後兩排或隨機排列；每人可個別設定方向、速度、大小、位置及配色，亦可直接在畫面中點選及拖曳
- **動態**：原地踏步，或在畫面中左右走動（走出畫面後會從另一邊出現）
- **外觀及動作**：配色、步行節奏、步幅、手臂擺幅；匯出時可選片長及幀數（15、24、25、30、50、60 fps）

所有繪圖及匯出均在瀏覽器內完成，無須伺服器，上載至 GitHub Pages 即可使用。

## 可匯出的格式

| 格式 | 用途 |
|---|---|
| WebM | 具透明度的影片，可於網頁及 Chrome / Edge 播放（匯出時須使用電腦版 Chrome 或 Edge） |
| GIF | 相容性最廣；由於 GIF 不支援半透明，可選擇將邊緣融合至指定背景色，使邊緣較平滑 |
| APNG | 透明邊緣最平滑，適用於網頁 |
| PNG 逐格圖片 ZIP | 每格一張 PNG，可於 After Effects、Premiere 等軟件以圖片序列匯入 |

## 上載至 GitHub Pages

1. 在 GitHub 建立新的 repository，並設定為 Public。
2. 選擇 **Add file → Upload files**，將本資料夾**內的所有檔案**（`index.html`、`app.js`、`figure.js`、`lib` 資料夾、`README.md`）拖放上載，然後按 **Commit changes**。
   - `index.html` 必須位於 repository 的最上層，請勿上載外層資料夾本身。
3. 前往 **Settings → Pages**。
4. 在 **Build and deployment** 下，Source 選擇 **Deploy from a branch**，Branch 選擇 **main**，資料夾選擇 **/(root)**，然後按 **Save**。
5. 約一至三分鐘後，頁面上方會顯示網址，一般為 `https://帳戶名稱.github.io/repository名稱/`。

## 在本機測試

直接開啟 `index.html` 無法運作（瀏覽器不允許以此方式載入 JavaScript 模組）。請在本資料夾開啟終端機並執行：

```
python3 -m http.server 8000
```

然後開啟 http://localhost:8000 。

## 檔案說明

- `index.html`：頁面及樣式
- `figure.js`：小人的繪製及走路動作（如需修改外形，請編輯此檔）
- `app.js`：控制項及匯出功能
- `lib/`：匯出所需的程式庫（授權詳見 `lib/LICENSES.txt`）
