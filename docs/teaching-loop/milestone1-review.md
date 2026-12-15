# 第一批功能：自动主会话教练接入

## 已实现代码

- lib/automatic-coach.js：每个真实用户根会话在其 agent.ctx 的 systemPrompt.context 中注册一次动态指导；插件加载前已存在的 roots、新建/恢复 agent/created 都覆盖；子代理、缺ID、不同session.id不注册。
- 每次模型上下文组装读取本会话的目标/待办/契约/Gate记录与候选参考。它不创建额外Agent、不请求模型、不发送用户消息、不修改任务、不改变权限。
- 目标或范围不足时先澄清/只读探索；普通闲聊不强制创建工程任务；暂停/停止/生产确认与原权限不被覆盖；候选不是执行授权，投影记录不等于独立核验证据。
- lib/index.js：apply接入自动指导；goalPhase兼容真实目标嵌套；契约投影保留目标、模式、允许路径和产物；stateVersion5重放旧缓存。
- 契约文本回退和structured meta现在使用同一个coachRecord，均携带同一完整性哈希和范围，避免旧宿主丢字段。

## 接口依据

本会话实际Cordis Inspect：Host agent/created为serial事件；systemPrompt.context支持{name,order,text}并返回disposer；agents.roots返回已有根会话；sessionProjections.stateOf读取指定Session的状态。没有猜事件名，也没有改DSH宿主。

## 独立审查与修复

独立Agent第一次复核提出F1高/F2中：解析器异常在automaticCoachText之前求值而逃逸；缺服务时ensureCoachProjection在每次组装注册新订阅。已增加两项复现测试，review-findings-before.txt记录失败（3次组装产生3个订阅）。

修复：text回调整体try/catch；apply向渲染器传纯注册表读取函数，不再在模型组装时调用会注册订阅的ensureCoachProjection。

独立复审Agent 984c85c3-7c6c-4316-bf00-93bc2b1492ea 实跑12/12自动指导测试通过，确认F1/F2关闭且限定范围内无新阻断缺陷。此审查不覆盖整个教学闭环或GUI。随后增加的契约通道一致性测试由当前执行AI回归，不能冒称独立复审已覆盖它。

## 回归证据

- scripts/automatic-coach.test.mjs：13项，覆盖作用域、已有/新建/恢复、读取隔离、无目标、范围/Hash、候选非授权、缺服务、异常、迟到回调、清理、零发送/零模型调用、真实apply与文本/meta一致。
- 契约通道缺陷修复前：contract-channel-before.txt，exit1。
- npm run check：exit0，191项行为测试passed、0failed，12项契约检查passed。
- 完整原始记录：milestone1-regression.txt。
- git diff --check：exit0，仅Git换行提示。
- automatic-coach.js SHA256：0f11297a2afaf27863adb0ee209e865a6cdb548e11b1c190c4a4de67847bde50。
- lib/index.js SHA256：7379733e0349a9117078f048b2b0004dde4a429d9fee8a8948e79645657493c4。

## 运行时边界与剩余功能

本轮coach_session_task读回的实际Host仍为旧代码戳06a6eb5a，因此不宣称运行中的模型已经获得新增上下文。需要整套改动完成后重载Host再核验；本轮没有重启当前应用、修改profile或部署。

后续必须完成：收紧教练记录的可信工具来源；阶段记录与当前契约版本关联；人工选拔UI调用已有原生命令并展示真实保存回执；竞技采用与实际执行分开记录；全链路独立审查及实际运行验证。

当前只完成首批自动指导的实现/本地测试，整体目标仍active，不能说“里面的功能全部完成”。
