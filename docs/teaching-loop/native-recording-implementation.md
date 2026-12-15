# 记录型人工评判：实现及验证

## 本轮实现

- Report 显式启用记录型人工评判；卡片默认仍需显式启用，并检查正确会话 owner、Session retain、React生命周期、安全随机ID和SHA256能力。客户端修订标记 native-human-r1。
- 用户明确填写候选版本、动作、评分、理由并同意保存请求身份后，才发送本会话 /coach-judge；不发普通聊天、不覆盖草稿、不请求裁判、不执行候选。
- matched只是接纳，保存需同会话持久回执与唯一人工记录、请求/场次/契约/候选版本/完整字段一致。唯一原始回执与等价重复回执分开，不凭声明saved确认。
- 首次发出前被取消或失败，仅在dispatched=false被明确证实时清理本次标记；已经发出的命令即使超时/切换仍可能完成，保留未知标记，不重试。
- 刷新后不保存明文理由，只有sessionId/requestId/runId/runHash/inputHash。可以通过实际宿主记录重算摘要确认保存；没有人工记录但存在唯一、合法、对应摘要的宿主拒绝回执也可确认拒绝并清理，之后可开始新的明确人工动作。
- 宿主命令只产生记录，最终以有序command/run与command/done的fold结果为准；不以handler初步返回或transport状态当最终保存。
- 自动指导新增当前契约内原生人工选择的精确候选参考：需要有效主回执与记录完全一致，绑定run/candidate/hash；退休、缺证据或版本失效后不会回退旧模型赢家；executionAuthorized始终false。读取原文后仍只按原用户权限/范围工作。这一Host helper修改尚需重载后实测。

## 独立审查

- e2c7cb98-a672-4cad-bff7-7e5bd65d6488 独立实跑宿主实际handler/回执helper/React挂载三组33/33通过；确认可在Report开启记录型功能。未把此结论说成实际GUI或整项完成。
- 384b0d10-9cd8-4af9-95e0-6deaa89eab05 独立实跑human-reference与automatic-coach测试18/18通过，确认人工选择反馈无来源升级或权限扩张；不证明运行Host已载入修改。

## 执行证据

- npm run check：256项行为测试passed、0failed，12项契约检查通过；最终原始记录 native-final-code-regression.txt。
- npm run check:native-ui：8项真实React/jsdom挂载passed、0failed；最终原始记录 native-final-ui-mount.txt；此后未修改客户端或Host业务代码。
- 实际Report挂载（非手工enabled卡片）接到真实handler与投影代码，确认matched不足以保存、真实fold后确认、刷新拒绝恢复后新动作可保存；依赖为调用者明确选定的现有本机React/jsdom，非真实网络Session。
- 可复核挂载命令：设置 DSH_COACH_REACT_TEST_PACKAGE 为包含react/react-dom的package.json，DSH_COACH_DOM_TEST_PACKAGE 为包含jsdom的package.json，然后 npm run check:native-ui。本机证据使用 E:/Agent/greetme-vnext/frontend/package.json 与 D:/Users/ex_tangqk2/.dsh/profiles/desktop/package.json，仅读取依赖，不修改其他项目，不自动安装。

## 真实候选与记录

本轮明确为功能验证调用了两个独立候选模型，仅生成方案文本，未写代码。来源与原文见 native-ui-real-candidates.json。当前会话实际记录场次 native-ui-real-candidates-v1，契约哈希3a380146a551d1935f93b52ca879faa8b077978b87f20c611764a290762d0010，场次完整哈希d2dc7a2655301b2724b381dc538f436dee96650a10a617b8dd674c9610c3c420。

未调用裁判：实际Tool返回degraded、无淘汰、无胜者、无变异；61/65只是本地参考分，不能作为优胜者。该完整场次用于真实GUI的人工方向记录，不授权执行方案。

scripts/verify-live-human-command.mjs before 已从当前会话落盘日志找到真实场次anchor（事件#4275），人工动作前没有对应记录；native-ui-live-before.json。此脚本只读当前会话，校验场次封印后重放目标原生命令，输出身份/摘要和状态，不输出理由或执行业务。

## 真实GUI与落盘回执核对

用户通过本会话结构化问题 native-human-live-check 确认：“新版本可见，提交后显示已保存人工评判”。这是用户在已认证界面的确认，不是本地fixture或浏览器截图。

随后执行只读脚本 `node scripts/verify-live-human-command.mjs after`，找到目标场次对应的3个不同requestId与3条saved原生命令回执。人工记录id分别为human-32f9cdedf3b015399b9afc22b58e8d505371f229296c81ea3e3e16f68bc61690、human-24202726cc6cb0541ce4c9b4c9da64621fe5f3a69e471f76dd32a7166bbbca4d、human-ee5bf20f33821f710b7cb4448a225357c7ba25a5e49c339ec0bb50969362878a；候选分别A、B、B，均actor=human-command、executionAuthorized=false。它们是不同请求的3次人工动作，不能声称“总共只产生一条”。每个请求记录与原生命令commandId、场次完整哈希、候选版本及契约哈希一致，证据native-ui-live-after.json。

记录型人工评判的正常GUI路径和真实回执已核验。此次没有收到新的截图，也没有读取Cookie、启动替代服务器或执行候选。

## 剩余运行时加载核验

新增自动参考helper及主会话guard仍需完整重载Host后另验：本轮最后coach_session_task读回Host代码戳e14e1d97，而磁盘index代码已改变。不能把客户端刷新/正常记录接口成功等同所有新增Host代码已经载入；需要用户完整重启DSH应用并回本会话继续，再核对代码戳和人工candidateReference。整个目标还未标记完成。

旧损坏缓存/未知请求继续只读fail-closed，不自动删除用户数据或重发；这是明确支持边界，不假称可以恢复全部不可识别历史。整个目标尚未标记完成。
