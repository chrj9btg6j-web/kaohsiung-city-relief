# 2026 高雄地面高程

`kh-moi-dtm2026-20m-3826.tif` extracts the existing viewer rectangle [120.267,22.575,120.348,22.683] from the MOI 2026 bare-earth DTM without resampling. The 432 × 613 Float32 subset uses the native 20 m TWD97 / TM2 121 grid, EPSG:3826. The rectangular tile envelopes the viewer extent with ≥120 m of padding. Elevations in metres use TWVD2001. NoData stays −32767 rather than introducing new ground elevations. Dataset license is Open Government Data License, Taiwan v1.0. See https://data.gov.tw/dataset/178729.

Provenance: the ministry-hosted TGOS download is region-limited in this environment. The original nationwide GeoTIFF and TFW were acquired unchanged from the public Docker registry image `outdoorsafetylab/moidemd:2026`, not sampled from its web API. Build documentation: https://github.com/outdoorsafetylab/moidemd . The container metadata and original rasters match the following recorded digests:

- Registry image: 1159a342d57c9408c55f659482c2dc84971acf36409736adfb3ab5314754ae65
- Raster-containing layer: 9045d77806bd719f41632c4138549b7ad6e8a768629507e2f670ce280c32c161
- Published `DEMg_tawiwan_20m_20260228_g14_update.tif`: f05912e2233b40497c1b9d7f469893f668823f72005a949e9634ce69303d0e3f
- Published matching TFW: 7e497cc09921a3fa2091d1a3680d99721883145ef77f700b88bc4211270ffa32

`diff_dtm.py` compares the prior viewer's decimetre buffer to the DTM sampled on the prior raster reference; 44,996 of 113,313 grid points at official ground heights between 1–30 m differ by more than +5 m (old vs. this DTM), median +3.84 m. The bare-earth mesh cannot verify lane grade, kerb height or bridge deck height; elevated layers require independent geometry. The original viewer's convention of 0.0 m for the display water plane can be retained on the water layer rather than altering the source DTM. For numerical comparisons, retain valid negative heights and clearly separate NoData.

Earlier reference: `kh-moi20m-historical-3826.tif` from https://github.com/OsmHackTW/terrain-rgb is an older redistributed MOI DTM resampled in native zoom-12 terrain RGB tiles. It is not a replacement for the exact 2026 TIFF.
