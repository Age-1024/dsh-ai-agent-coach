# 报告页实时投影订阅修复

## 实际观察

用户截图显示旧的失败总状态和 1/5 待办；同一会话实际 coach_session_task 已读回通过 4/4、当前契约哈希和事件 #7441。截图本身未包含下方四个 Gate 区域，因此不据此断定逐项渲染错误。

原客户端 App 仅从 useSessions 会话列表的 projectionValues 取报告值，没有持有所选 Session，也没有订阅其 projection face。该代码缺口可以让报告依赖旧列表快照。

## 确认过的运行接口

通过 Client Service Inspect 查询 sessions：
- retain(id, {source}) 返回 SessionReference；ready 返回 SessionBinding；release 释放引用。
- binding.session.projections.faceOf(key) 返回 ObservableSnapshot。
- ObservableSnapshot 提供 getSnapshot 与 subscribe。
- refreshProjections(sessionId) 是一次初始读取，不用于轮询。
- 可用 retain 来源包括 controllerOperation。

## 客户端修复

- inject 新增 sessions。
- 所选报告使用 LiveReport，持有当前会话，做一次初始读取，订阅 coachTask、goal 和 todos。
- 使用 React useSyncExternalStore，在同一页面接收更新，无需重新选择会话。
- live null 是权威的空值，会覆盖旧列表；undefined 暂未同步时明确显示等待/列表快照。
- 展示实时订阅状态与收到的 coachTask.updatedSeq，不把旧列表序号冒充实时序号。
- 离开时 release 会话，退订 source；异步 ready 迟到后不会更新已离开的报告。
- 获取失败会显示错误，不默默声称数据是最新的。

## 验证

npm run check：exit 0，137 项行为测试及12项契约检查通过。
受控 Hook 回归让同一个旧列表行保持 fail，而实际外部投影从 fail 更新到 pass；同一 LiveReport 收到回调后展示通过4/4、更新证据、事件#7441和新目标。仅 retain 一次、初始读取一次；清理后所有监听与引用释放。
另覆盖权威 null、ready 迟到与获取错误。该回归不是浏览器截图验收。

## 运行边界

未改动宿主 lib/index.js，代码戳仍为 bfb59d26；不需要为客户端补丁重新生成契约或重跑 Gate。
当前真实投影已经通过4/4，实际会话工具读回事件#7441及正确的完整契约哈希。用户刷新后的最终核验选择“已订阅实时投影，显示通过4/4，四项证据及引用可见”，确认报告页已与宿主对齐。该证据来自用户真实界面确认，不把受控Hook测试当成浏览器验收，也不承诺HMR自动生效。
