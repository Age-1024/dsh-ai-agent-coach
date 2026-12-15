# 原生人工评判：受控真实 React 挂载验证

## 测试环境与边界

使用本机已有 React 19.3.1、jsdom 26.1.0 在离线受控环境挂载客户端真实 JudgingCard。`enabled:true` 仅在测试显式传入；实际 Report 未传该参数，默认 false，生产提交入口仍禁用。Session 服务为模拟对象，没有调用运行中 Host、发聊天、请求模型或执行候选。

## 验证

`node --test scripts/native-judging-unit.test.mjs scripts/native-judging-mount.test.mjs`：exit0；16项通过，原始输出 `round9-mount-output.txt`。

挂载测试覆盖：输入候选/评分/理由及明确暂存同意后提交一次；matched仅等待、不显示已保存；卸载重挂载从sessionStorage恢复同请求、不自动重发；注入同会话模拟持久投影后确认保存并清除journal；生产默认路径填表后依然禁用且零命令；retain未完成时切换会话，迟到ready不能向原会话发送命令，引用释放。

单元测试补充journal过期、JSON损坏、重复写入、超限及存储拒绝时fail-closed。`git diff --check` exit0，仅Git换行提示。

## 未完成

这些是本地fixture与隔离挂载证据，不是实际DSH GUI或宿主命令完成证据。仍需：受控挂载中验证超时同请求重试/重复回执、拒绝/跨刷新/跨会话/损坏存储恢复、并发，Host原生命令真实日志配对以及独立全链路审查。依赖来自本机其他安装目录，当前命令未加入`npm run check`，不可声称可移植自动回归。已请求独立只读审查；按钮继续保持禁用。
