# 美食地圖 🍜

和朋友一起收藏想吃、吃過的餐廳。網頁做成 PWA，可以加到手機主畫面，用起來像 App。

## 功能（第一版）

- **多個群組**：例如「吃貨小隊」「家人聚餐」，上方下拉切換
- **邀請朋友**：分享邀請連結或 QR Code，朋友點開登入後自動加入；管理者可重設連結、移除成員
- **收藏地點**：搜尋店名/地址、貼上 Google Maps 連結、在地圖上點選，或用目前位置
- **分類**：每家一個，地圖上用對應圖示顯示（預設義大利麵、Pizza、漢堡、拉麵等 16 種，群組可自己新增）
- **標籤**：自由加多個，例如約會、平價、要排隊
- **備註、連結**
- **吃過了**：每個人各自標記 😋 好吃 / 😐 普通 / 👎 不好吃，加心得和日期；地圖圖釘顏色顯示整體評價（灰色＝還沒吃過）
- **地圖／清單切換**，依狀態、分類、標籤、關鍵字篩選；清單可依「離我最近」排序
- **🎲 今天吃什麼**：從目前篩選結果隨機抽一家
- **一鍵導航**（開 Google Maps）
- 群組成員之間**即時同步**

## 兩種模式

| | 試玩模式 | 雲端模式 |
|---|---|---|
| 需要設定 | 不用 | Supabase（免費） |
| 資料存在 | 這台裝置的瀏覽器 | 雲端資料庫 |
| 邀請朋友、多人同步 | ✗ | ✓ |

沒有填 `.env` 時會自動進入試玩模式，可以先玩看看介面。

## 在電腦上執行

需要 Node.js 20 以上。

```bash
npm install
npm run dev
```

打開終端機顯示的網址（例如 http://localhost:5173）。

## 設定雲端資料庫（Supabase）

1. 到 https://supabase.com 註冊並建立一個新專案（免費方案即可）
2. 左側 **SQL Editor** → New query → 貼上 `supabase/schema.sql` 全部內容 → Run
3. 登入方式是 Email＋密碼，**不用改信件範本**。Supabase 預設註冊後要點確認信；如果想省掉這步，可以在 **Authentication → Sign In / Providers → Email** 關掉「Confirm email」
4. **Authentication → URL Configuration**：Site URL 和 Redirect URLs 填上你部署後的網址
5. **Project Settings → API**：複製 Project URL 和 anon public key
6. 在專案資料夾複製 `.env.example` 成 `.env`，貼上這兩個值，重新執行 `npm run dev`

> Supabase 內建的寄信服務（確認信）每小時只能寄少量信件，自己和朋友用夠了；人多的話可以在 Authentication → SMTP 設定自己的寄信服務。

## 部署上線（讓手機可以用）

PWA 和定位功能需要 HTTPS 網址。推薦免費的 Netlify、Vercel 或 Cloudflare Pages：

**最快的方法（Netlify Drop）**
1. 先設定好 `.env`，執行 `npm run build`
2. 打開 https://app.netlify.com/drop ，把 `dist` 資料夾拖進去
3. 拿到網址後，記得回 Supabase 第 4 步把網址填進去

**用 GitHub 自動部署（Vercel / Netlify）**
把專案推到 GitHub，在 Vercel 或 Netlify 匯入，Build command 填 `npm run build`、輸出資料夾 `dist`，並在環境變數加上 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`。

## 加到手機主畫面

- **iPhone**：用 Safari 打開網址 → 下方「分享」→「加入主畫面」
- **Android**：用 Chrome 打開 → 右上角選單 →「安裝應用程式」或「加到主畫面」

## 技術說明

- React 19 + Vite 8 + vite-plugin-pwa
- 地圖：Leaflet + OpenStreetMap（不需要 API key）
- 地址搜尋：OpenStreetMap Nominatim（免費，有流量限制，個人使用沒問題）
- 後端：Supabase（登入、資料庫、權限、即時同步）
- 權限：所有資料表都開了 Row Level Security，只有群組成員看得到該群組的地點和評價，每個人只能改自己的評價

### 檔案結構

```
supabase/schema.sql      資料庫結構與權限
src/api/supabase.js      雲端模式
src/api/local.js         試玩模式
src/App.jsx              主畫面、篩選
src/components/          地圖、清單、新增/編輯、詳細頁、群組頁、登入
```

## 已知限制

- Google Maps 的短網址（maps.app.goo.gl）抓不到座標，請先在瀏覽器打開，複製網址列的完整網址再貼上，或直接搜尋店名
- 離線時可以打開 App、看過的地圖圖磚會快取，但新增/修改需要網路

## 之後可以加的

照片上傳、營業時間與公休提醒、想吃清單投票、星等評分與必點/雷品項。
