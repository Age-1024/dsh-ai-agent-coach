# 第二批功能：可信记录与阶段执行报告

## 本轮范围与已完成实现

1. lib/record-source.js：只有宿主先提交的教练tool/call与匹配tool/result，且消息role、toolCallId、source.kind/callId、序号和成功状态一致，才允许写入该工具对应种类的教练记录。无关read输出、候选文本、自报meta工具名、失败、重复结果和ID冲突不能写入契约/Gate/阶段状态。
2. 已处理调用保存在最多4096项的有界台账，结果消费和turn/end均关闭身份；不能以同ID重新提交call/result整对；满时拒绝而非驱逐旧身份。pending最多128。
3. lib/stage-records.js / stage-tool.js：coach_stage_report提交精确阶段ID、契约哈希、状态、备注与证据引用。只支持in_progress/reported/blocked/failed，自报pass/completed拒绝；reported缺引用转换blocked。每条保存实际工具来源，最多200条且不删除旧日志。
4. 阶段关联Gate由生成契约显式声明。匹配记录只能显示gate-recorded，不代表原始证据或独立审阅被核实；verified始终false。未经上一阶段对应结构记录不能跳阶段，旧契约Hash不能复用，新契约清当前资格但旧日志仍在。
5. registerCoachProjection使用宿主可信header/inheritedEventCount初始化真实owner；继承前缀不作为新会话自己的记录。普通根fork可生成并报告自己的任务；子fork/未知继承边界不获得用户任务状态。stateVersion8重建旧缓存。wire不暴露内部pending/closed/继承台账。
6. 自动教练上下文读取stageState；本会话报告显示阶段ID、工作说明、引用、契约版本与来源事件，不再固定为待证据。
7. UI与reviewTool明确当前Gate能力仅为契约/证据结构检查，显示“Gate记录/结构检查通过”，独立验收显示未验证；不把字符串引用或结构通过冒称独立验收。

## 独立审查与修复

第一次独立复核提出needs_revision：
- R2-01 high：UI把结构检查pass标成独立验收通过。
- R2-02 medium：消费后忘记callID，整对重放可重复追加。
- R2-03 medium：fork继承owner后，新契约也无法报告阶段。

全部已按上列1–7修复并补直接回归。重点回归初次83项中82通过，暴露阶段工具用了旧注册表引用；修复为优先读取执行作用域的sessionProjections，后续完整回归通过。

独立复审Agent 92337ce5-b731-4469-bd97-faff79a1f531 实跑source/stage/client三组83/83通过、0失败、exit0；额外断言确认执行scope服务优先、turn/end关闭ID、wire隐藏内部台账、stateVersion8。明确pass仅限本批代码与离线测试，不是新版Host/GUI实际加载或整套闭环验收。

## 可复核测试

- npm run check：exit0；223项行为测试passed，0failed；12项契约检查passed。
- 原始输出：milestone2-final-regression.txt。
- 重点修复记录：milestone2-review-repairs.txt（保留初次1项失败，不覆盖）。
- 历史正向测试由独立Agent迁移匹配call/result夹具，保留原断言；scripts/record-source.test.mjs直接使用生产reducer测试攻击路径，不使用自动配对夹具。
- git diff --check：exit0，只有Git换行提示。

## 真实日志兼容性核对

scripts/inspect-coach-source-log.mjs只读本会话压缩日志，不输出聊天正文或凭据。使用实际zstd帧消费长度解码；第一次只解头部不是完整证据，已修正并重跑。

live-source-log.json记录：1969行、1058帧；10条历史教练结果具有tool角色、toolCallId和source.callId且双ID一致；教练写入工具重复调用ID为0。它证明新来源校验所用身份字段与本会话真实Host格式兼容，但不证明新功能已经在运行中的Host加载。

## 尚未完成

本轮未重启当前Host或修改profile，未运行真实候选/裁判竞技，未将候选当代码执行。人工选拔UI仍需接原生保存回执，方案采用仍需与本会话工程落实记录关联；完整运行时/GUI核验在这些功能完成后进行。整体目标仍active。
