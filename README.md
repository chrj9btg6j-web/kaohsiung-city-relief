# 高雄市區 3D

可切換原色、上色、爆炸圖；圖層面板有大港橋定位。可匯出所選圖層的平面 PNG 或 DAE。

## Sources
- [國土測繪中心多維度國家空間資訊服務平臺](https://3dmaps.nlsc.gov.tw/FrontMap/)：官方建物 3D 圖層及高度資料；[道路面場景](https://i3s.nlsc.gov.tw/road/i3s/SceneServer/layers/4)：道路面輪廓與道路分類。五福四路兩路口標線和路口面由國土測繪中心之正射影像核對。
- [Overture Maps Foundation, buildings, 2026-11-18.0](https://docs.overturemaps.org/guides/buildings/)：建物補繪；包含 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)（ODbL）及 [East Asian Buildings](https://doi.org/10.5281/zenodo.8174931)（CC BY 4.0）。另含 OpenFreeMap 地圖資料。
- [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)：地形展示。
- [交通部 · 大港橋](https://web02.mtnet.gov.tw/0/News/Detail/47889?Type=O)、[高雄旅遊網 · 大港橋](https://khh.travel/zh-tw/attractions/detail/1147/)：大港橋尺寸與結構；[港區土地開發](https://www.kpld.com.tw/attach/9773199203.pdf#page=43)：大港倉 KD7–KD10 配置、開口與外觀；倉庫樓高為依圖估計。
- [捷運工程局 · 愛河輕軌橋](https://mtbu.kcg.gov.tw/Station/C001410?PageType=1&id=6ac2175e-c901-4458-a068-f092a791d391)：愛河輕軌橋。
- Earcut 2.2.4：ISC license（附檔）。

## 街道與用地圖層
人行道、分隔島、標線、路燈、號誌位置與大港橋可獨立顯示。現況用地開關同時顯示用地平面與依落點地面用途著色的房屋；都市計畫立體邊界 24 m 為表現高度，不代表法定高度。
- [內政部國土管理署「人行道」2026.06](https://data.gov.tw/dataset/58791)：官方人行道現況面資料，依視窗裁切。
- [高雄市政府工務局公園處路燈清冊](https://data.gov.tw/dataset/104467)：模型範圍內的路燈及可取得之高度，分區來源見 streetlights-sources.json。
- [© OpenStreetMap 貢獻者](https://www.openstreetmap.org/copyright)（ODbL）：標為 highway=traffic_signals 的位置；圖示是定點表示，不代表實測燈桿位置或燈組數量。[Geofabrik Taiwan extract 2026-12-06](https://download.geofabrik.de/asia/taiwan.html)，本範圍摘錄 osm-signals.geojson。
- [國土測繪中心 · 2024 年都市計畫正射影像](https://maps.nlsc.gov.tw/wmtsTOPON1KPHOTO/1.0.0/WMTSCapabilities.xml)：中央公園西側中華三路／五福三路標線及實體分隔島。
- [內政部國土測繪中心 · 國土利用現況調查](https://maps.nlsc.gov.tw/pro/get_map_message.jsp)：即時取用公開 WMS LUIMAP，依官方色碼分類；未鏡像存放地圖影像。
- [高雄市政府都市發展局 · 空間圖資](https://urbangisdata.kcg.gov.tw/ODA/web_page/ODA020100.jsp)：高雄市主要計畫、經貿園區、鳳山、澄清湖官方分區資料，以概括類別顯示。
- OpenStreetMap 已明確標識的道路分隔島封閉輪廓，摘錄見 osm-medians.geojson（ODbL）。

## 2026 裸地、路面與交通圖層
- [內政部地政司・2026 年版 20 公尺 DTM](https://data.gov.tw/dataset/178729)（政府資料開放授權條款第 1 版），由 [moidemd 公開鏡像](https://github.com/outdoorsafetylab/moidemd) 校驗後擷取。坡地保留原起伏；較窄的碼頭直立邊與岸坡以岸線及鄰近陸地高度建模，沒有把 20 公尺格網硬切方塊。
- [高雄市都市計畫・高雄港 10 號碼頭潮位](https://urban-web.kcg.gov.tw/KDA/web_upload/KDA05/KDA0501/%E8%A8%88%E7%95%AB%E6%9B%B8%28%E7%99%BC%E5%B8%83%E5%AF%A6%E6%96%BD_%E5%9B%9B%E8%B2%A8%E6%AB%83%E6%A1%88%2920250319172540-7.pdf#page=52)：代表海面採 2016–2020 年平均潮位 TWVD2001 +0.265 m。港面不是從裸地 DTM 取值，也不代表即時潮位；分離水域由周圍陸地地形估高。
- 國土測繪中心原始道路三維圖層：橋面保留原始三角面高程，不因換用裸地資料重新貼地。路面與標線使用不同高度，人行道面高出道路約 15 cm（模型標準），不表示逐處路緣實測值。
- 斑馬線：航照描繪的標線與 OpenStreetMap 明確標記的穿越道各為一層；後者依已登錄的中心路徑建模，白條間距不是街道實測。詳見 MAPPED-CROSSWALKS-SOURCES.md。
- YouBike、捷運、輕軌、臺鐵及公車站獨立開關，資料來源見 transit-sources.json。
- 燈位校對：比對路面、人行道、建物與水體後顯示 36,336 點。35,302 點沿用原座標，1,034 點於同道路內依可辨認的路緣微調不超過 2m。夜景光暈為依燈位的視覺化，不是實拍亮度、燈具色溫或運作狀態。位置篩選在 lamps-qc-stats.json。
- 房屋：重採同一官方建物的對應圖元，修復量化破面，保留真實斜邊與原有高度。詳見 ROOF-GEOMETRY-SOURCE.md。
- 街道底紋：官方路面輪廓完整保留。圖面上僅有開放道路中心線的空缺區以灰色底紋連接，不把這些近似寬度當測繪道路面匯出。

## 實測汽車流量
33 個可定位路段，2025 年 6 月平日早尖峰、晚尖峰及離峰（不含機車）。雙向皆有數才加總；單向缺測不與雙向合計相比。線條指報告中的路段，不是逐點量測或即時路況。[高雄市政府交通局原始紀錄](https://www.tbkc.gov.tw/Message/Gopen/RoadTrafficAndSpeed)，路段幾何 © OpenStreetMap contributors（ODbL），詳見 TRAFFIC-COUNTS-SOURCES.md。
