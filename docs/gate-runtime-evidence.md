# Gate 链路真实运行时验收证据

## 环境和当前契约

- 会话：session-2e81571d-8823-4c03-95e4-6ffb3d48b969。
- 重启后实际 coach_session_task 代码戳：bfb59d26，与磁盘完整哈希前八位一致。
- 契约 ID：coach-feature-gate-验收链路运行时验收。
- 当前完整契约哈希：038d4a5419e11d587e4f0ae5495fc7ce5a89e414a671c41d9e0f974c3b305fb5。
- 完整契约保存于 gate-runtime-contract.json；同输入通过真实工具生成并通过本地同一构造函数获得完整对象，未裁剪字段参与验收。

## 逐项依据

### context-understood

宿主工具使用 output.presentationMeta 将 coachRecord 写入 tool/result 的 meta；applyCoachSessionEvent 优先消费 meta。当前 Gate 工具已有 gate-review 结构化记录，coachTask 已有 review 和 reviewIssue。客户端 reviewOf 按当前契约 ID 和完整哈希校验，报告页及大盘从此报告读取状态。
来源：lib/index.js、client/client.js、scripts/gate-review.test.mjs。

### scope-controlled

命令：git diff 0e0c685^..HEAD --stat；git diff 0e0c685^..HEAD -- lib/index.js client/client.js package.json。
本次实现与回归修改仅在已声明的 lib/index.js、client/client.js、scripts/、docs/、package.json 内。代码差异保存于 gate-runtime-source-diff.txt。没有新增依赖，没有修改 DSH 安装文件。

### behavior-correct

1. 真实调用 coach_task_contract 生成当前契约。
2. 真实调用 coach_gate_review，输入当前完整契约和空证据，返回 fail，0/4。
3. 下一次真实 coach_session_task 从投影读回 fail、0/4、当前 ID、当前完整哈希、4 项结果；更新事件 #7395，最近记录 gate-review。
4. 用户通过 GUI 问答确认：总状态和四个 Gate 都显示失败，证据说明也可见。问题中明确核验的是独立验收失败、Gate 0/4、每项失败和“未提交与该 Gate 对应的证据”。
5. 以同 ID、不同 acceptance 的完整合法契约再次调用 Gate 工具，负向契约哈希 801335df289d21346daf0a542b00fa6138386be4dcb0759eb0f0c7734647d177。
6. 当前契约没有被更换。随后真实 coach_session_task 读回无效，错误“Gate 报告与当前完整契约哈希不匹配”；更新事件 #7426。错配报告没有被应用到当前契约。
7. 正向报告保存后，实际工具持续读回通过4/4及事件#7441。修复报告页仅依赖旧列表快照的问题后，用户在实时报告核验中确认“已订阅实时投影，显示通过4/4，四项证据及引用可见”。

### regression-covered

重启后的本次命令：npm run check；exit 0；133 项行为测试 passed，0 failed；12 项契约检查 passed。
原始输出：gate-runtime-test-output.txt。
覆盖：实际注册契约/Gate 工具→meta→投影→回放/序列化恢复，契约 ID 和哈希错配，契约更换清除旧报告，空证据，只有说明没有引用，阻塞/无效，逐项混合状态，客户端错配防护，会话工具读回状态。

## 正向读回与历史 GUI 未决项（现已解决）

- 随后对当前契约提交本次真实代码差异、测试输出与用户负向 GUI 确认，coach_gate_review 返回 pass、4/4。
- 实际 coach_session_task 从投影读回通过、4/4、当前哈希 038d4a5419e11d587e4f0ae5495fc7ce5a89e414a671c41d9e0f974c3b305fb5、逐项证据 4 项，更新事件 #7441。
- 用户首次正向 GUI 核验选择“总状态已通过，但逐项状态或证据不完整”。随后截图显示仍停留在失败状态与旧待办；原报告没有订阅所选会话的实时投影。
- 客户端补丁 b52fea5 为 LiveReport 接入真实 sessions 服务及 projection face，保留后订阅 coachTask、goal、todos，退出时释放引用。
- 用户刷新后最终核验选择“已订阅实时投影，显示通过4/4，四项证据及引用可见”。因此当前报告页状态、逐项证据与投影读回已对齐。
- 137项行为测试和12项契约检查通过；新增动态测试保持列表快照不变，实际订阅收到失败转通过并更新证据。最新完整输出为 gate-live-subscription-output.txt。
- 最后将报告证据更新为客户端订阅修复及137项完整回归输出，再次真实提交Gate工具，通过4/4；实际会话工具从投影读回最终事件#7708、同一完整契约哈希、4项证据。之前#7441为首次正向报告，保留为历史。
- 最终宿主完整源码哈希：bfb59d26696d2aa871e67f4f376802464d92d4205b077205c7a685ebc7067c36；客户端完整源码哈希：49a0cb54e90af5af6fe90e5dcb34baa55db3df5591d554f919f26ff5e9b0ea91。
- 本次完成范围为 Gate 报告链路及报告页真实显示，不是对整个 AI 教练所有自动化功能的完成声明。

## 边界

- 本次未调用外部裁判模型，没有消耗另一个模型的额度。
- 工具的 Gate 规则检查证据说明和引用字段，并不自动执行引用的命令或独立核实文件内容。这里的命令结果和 GUI 确认来自本会话真实工具及用户答复，不是把测试夹具当成产品完成证明。
- 本文件记录的是 Gate 数据链路验收，不宣布整个 AI 教练原始功能、自动工程执行和校准全都完成。
