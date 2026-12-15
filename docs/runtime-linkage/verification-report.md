# AI 教练会话联动：本轮验证报告

## 范围

本轮以当前工作区为准：插件已是 0.9.0，旧的 localStorage 任务/自动输入提示逻辑已被其他改动替换。本轮不回退这些改动，也不修改宿主、用户会话数据、模型路由、权限或其他已有 Host 改动。

修改仅限：`client/client.js`、`scripts/client-render.test.mjs`、新建的 `scripts/runtime-linkage-check.mjs` 和本目录证据。

## 实际加载来源

- 会话环境：`DSH_PROFILE=desktop`。
- 桌面安装目录 `D:/Users/ex_tangqk2/.dsh/profiles/desktop/node_modules/dsh-ai-agent-coach` 是指向 `E:/Agent/ai-agent-coach` 的 Junction。
- 19387 监听进程是当前 DeepSeek Harness 桌面进程（本轮观测 PID 21768）。没有启动替代服务器，没有重新安装或切换 profile。
- `coach_session_task` 读回的 Host 代码戳 `06a6eb5a`，与当前磁盘 `lib/index.js` SHA-256 前八位一致。仅证明 Host 代码版本一致，不证明浏览器已重载本轮客户端补丁。
- 当前 Client Inspect 可见 AI 教练主面板与会话头部入口。新版没有认领输入框/右侧 Tab，不能把这些旧入口缺席误报为插件未加载。

## 可复现缺陷与修复

新版会话顶栏按钮原来只调用 `layout.selectPanel('ai-agent-coach')`，没有传递它所属的 Session ID。主面板选择初值为 null，因此打开的是总览，而不是该会话报告。这仍然是不完整的会话联动。

新增四项真实组件/受控 Hook 行为测试，修复前其中三项失败：

1. 从根会话顶栏打开必须展示该会话报告与精确 ID。
2. 从另一个根会话打开必须切换目标，不带入前一会话进度。
3. 子会话/未知会话不得重定向根会话报告。
4. 已挂载主面板收到选择通知后更新，返回按钮能回到总览。

修复使用一个只负责导航的短期 external store，通过 `useSyncExternalStore` 驱动主面板。顶栏在调用布局导航前提交精确 Session ID。既有实时投影订阅继续负责数据，不创建假任务绑定、不写 localStorage、不提交用户消息、不覆盖草稿、不自动将 Gate 改为通过。

## 验证结果

- `node --test scripts/client-render.test.mjs`：修复前 exit 1；失败记录 `navigation-before.txt`。
- 同命令修复后：exit 0，49 passed、0 failed；记录 `navigation-after.txt`。
- `npm run check`：exit 0，176 行为测试 passed、0 failed，12 契约检查 passed；完整记录 `regression.txt`。
- `git diff --check`：exit 0；仅有 Git 换行转换提示。
- 客户端 SHA-256：`682e6da9472bb014e2a4e5dde2261d39005a94af65f32f33b7a4c4f1e8d454c6`。

## 真实 GUI 检查：blocked，不是 pass

使用已安装 Edge/Playwright 对现有 `http://127.0.0.1:19387` 做隔离浏览器验证，没有启动新服务器。当前会话提供的 DSH_WEB_URL 只有基础地址，不含能登录独立浏览器的启动凭据。实际 HTTP 状态为 401，页面明确显示：

> dsh web authentication required; reopen the URL printed by dsh web.

因此本轮无法从该隔离浏览器核验最终点击与渲染。`browser-report.json` 保存 `blocked-authentication`，`failure.png` 是认证失败现场，不是产品成功截图。不读取/复制桌面 Cookie，不构造认证凭据、不绕过校验、不关闭认证。

## Gate

- context-understood：pass（本轮工具轨迹中的 runtime 环境、Junction、Client Service/Slots Inspect 和 Host 代码戳）。
- scope-controlled：pass（上述本轮文件范围，保留已有其他改动，未改安装配置或用户记录）。
- behavior-correct：本地组件/Hook 层 pass，GUI 层 blocked；证据为导航失败/修复后的原始测试，以及 401 浏览器报告。
- regression-covered：本地 pass；176 项行为测试和12项契约检查。不是独立工程交付验收。

## 后续真实验收

需要当前已认证桌面界面加载本轮客户端补丁后，点同一根会话顶栏的 AI 教练入口，确认直接打开其报告，再从第二个根会话重复，确认 ID 和待办隔离，并核对当前报告的实时订阅提示与事件序号。

刷新是否足以重载该客户端模块仍未实测。不要保证刷新就能生效，也不要把重启插件等同于模块缓存刷新。若模块仍旧，需由用户确认重启当前桌面应用，再按以上步骤验证。

本轮目标保持 active：真实 GUI 联动尚缺验收证据。
