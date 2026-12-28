# 课匠 CraftClass（通用教学版）

师半功倍团队开发的 Agent Skill，面向高校多学科教学。围绕同一教学目标生成教案、离线互动课件、学生作业和教师批改页，支持成绩统计、反馈与订正。

**[下载课匠技能包（ZIP）](https://raw.githubusercontent.com/houyingjie2026-design/CraftClass/main/CraftClass-Skill.zip)**　
[查看技能定义](SKILL.md)　[完整实例](references/完整实例.md)　[自测说明](tests/自测.md)

## 快速体验

1. 将上方 ZIP 导入支持 Agent Skills 的智能体。手动安装时，将其解压到技能目录下的 `craftclass` 文件夹，确保 `SKILL.md` 位于该文件夹根目录。
2. 在智能体中选用课匠，输入以下提示词。

   > 用课匠做一个《高等数学》里“函数的极限”的完整实例。面向大一学生，课时 45 分钟，重点解释为什么极限值可以不同于函数值。

3. 打开完整演示包中的“双界面演示.html”体验模拟批阅与统计。实际教学时，教师保留教师包，只向学生分发学生包。

## 本地复现随包示例

准备 Node.js 18+ 和 Python 3.10+，在技能根目录运行以下命令。输出目录请使用新目录。

```sh
node scripts/build.cjs tests/course.json --check
python scripts/package.py tests/course.json demo-output --demo tests/demo.json
```

示例涵盖卷积神经网络、条件概率、英文校报审稿和叙事写作。演示记录均为模拟数据。请勿将真实学生作答、成绩或教师备份上传至公开仓库。
