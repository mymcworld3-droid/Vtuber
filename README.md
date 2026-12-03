# 雲珩 VTuber Studio

科技 × 修仙，銀紫髮、無眼鏡的虛擬形象。使用 Canvas 2D 與 MediaPipe Face Landmarker 實作瀏覽器端臉部動作追蹤原型。

## 啟動

```bash
python3 -m http.server 8000
```

開啟 http://localhost:8000 ，點擊「開啟鏡頭」並允許權限，偵測到臉部後校正中立姿勢。也可先使用展示模式。公開網站需使用 HTTPS。可在 GitHub Settings → Pages 選擇 Deploy from a branch、main、/(root) 啟用 GitHub Pages（此專案尚未代為啟用）。

## 功能

- 頭部轉向、傾斜、獨立眨眼、嘴型及微笑追蹤。
- 動作幅度、平滑程度、背景切換及全螢幕。
- 鏡頭影像在瀏覽器處理，不辨識身分、不上傳攝影機影像。首次追蹤須下載外部 MediaPipe 程式與模型。

## 模型狀態

目前 index.html 內嵌角色肖像，採用 2D 圖像變形，並非 Live2D Cubism 模型。完整正面立繪和 37 個拆件 PNG 尚未匯入 GitHub；拆件需對齊與補繪後才能進行正式網格綁定。尚未在真實攝影機上驗證。請勿將真人參考照片加入公開儲存庫。
