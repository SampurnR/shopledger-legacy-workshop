# ShopLedger product demo draft

This folder contains the source and assets for a narrated, whole-application product tour. It introduces the target users and walks through the dashboard, point of sale, order register, customer Khata, stock and GST audit, and printable invoice.

## Preview and render

From this folder, serve the page over HTTP:

```powershell
py -m http.server 8765 --bind 127.0.0.1
```

Open `http://127.0.0.1:8765/demo.html`, then choose **Render narrated video**. The page uses the browser's MediaRecorder and downloads MP4 when supported or WebM otherwise.

The final video is not included in this draft PR; it has not been rendered yet. The screenshots use the local sample workspace. The checkout shot is a draft and does not submit an order.
