# 沙盘前端优化说明（分支 optimize/sandbox-frontend）

## 目录结构
- `dc_index.html` 页面骨架（引用外部 CSS / JS）
- `css/app.css` 从原内联 `<style>` 抽出的全部样式
- `sim/ui.js` 从原内联 `<script>` 抽出的界面与交互逻辑
- `sim/engine.js` `electrical.js` `cooling.js` `it_hvac.js` `control_faults.js` `adapter.js` 原有仿真模块（未改动）

## 本次改动
1. 拆分内联代码：样式 -> css/app.css，界面脚本 -> sim/ui.js；HTML 体积由约 388 KB 降到约 5 KB，脚本可被浏览器单独缓存。
2. 补充 SEO/基础元信息：description、keywords、favicon、noscript 提示。
3. 清理编辑器遗留属性：data-page-node-id、data-pnid-children、pnid 注释全部移除。
4. 修复重复 ID：UPS 并机面板第二套重复的 upPane / upLdR / upLdV 改为 upPane2 / upLdR2 / upLdV2，绑定逻辑做了 fallback，两种模板都能正常响应。
5. 去掉硬编码本机地址：SCN_API 改为相对路径 `/api/scenes`，不再在公网访问时指向 127.0.0.1:8099。
6. 无障碍：顶部场景库 / 操作说明 / 全屏 / 复位视图按钮补 aria-label。

## Nginx / 网关层配置状态（2026-12-06 更新）
- [x] 安全响应头：X-Frame-Options、CSP、X-Content-Type-Options、Referrer-Policy、HSTS（HTTP 下 HSTS 会被浏览器忽略，待启用 HTTPS 后生效）
- [x] gzip 压缩：text/css、application/javascript、image/svg+xml（ui.js 由 325KB 压到约 115KB）
- [x] 站点目录清理：10 个旧 `.bak` 备份移至 `/root/dc-backups/`（未删除）；后端源码 `scene_server.py` 与数据 `scenes.json` 由 Nginx 直接返回 404
- [ ] 静态资源 Cache-Control 长缓存（待配置）
- [ ] HTTP 跳转 HTTPS（需先部署证书）

## 上线前检查
- [ ] 本地打开 dc_index.html，配电、暖通、UPS 面板与按钮交互正常，控制台无报错
- [ ] 后端 /api/scenes 不可用时，页面有降级提示、不白屏
- [ ] 窄屏与常用分辨率布局正常
- [ ] 备份服务器旧站点目录后再覆盖
