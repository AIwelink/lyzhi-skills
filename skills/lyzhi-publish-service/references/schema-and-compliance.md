# Lyzhi Creator Bundle Schema & Compliance Reference

所有通过 CLI（`bundle-push`）、MCP（`lyzhi_publish_creator_bundle`）或网页导入台提交的数据均由荔知后端 `@aiwelink/contracts` 严格校验。

## 1. 平台合规底线（触发即被后端拦截）

- **严禁违规承诺或学术不端词汇**：正文中不得出现正向承诺的 `代写`、`代做`、`代打`、`保证录取`、`保证拿到 offer`、`包过`、`百分百通过`。
- **允许反向免责声明**：在 `boundaries` 与 `excludedItems` 中写明 `不代写、不代做、不承诺录取或保过结果` 是合规且推荐的（未传时后端会自动补齐默认免责边界）。

## 2. JSON 结构与字段长度约束

```json
{
  "submitForReview": false,
  "providerProfile": {
    "headline": "一句话定位，最多 80 字符",
    "bio": "个人简介，最多 800 字符",
    "skills": ["最多 6 个标签", "每个标签 1-40 字符"],
    "experiences": [
      {
        "kind": "project",
        "title": "经历标题，1-120 字符",
        "description": "经历详情与成果（支持 Markdown），1-800 字符",
        "startDate": "2025-06",
        "endDate": "2025-09",
        "visibility": "public"
      }
    ]
  },
  "services": [
    {
      "title": "服务标题，1-40 字符（注意不要超过 40 字！）",
      "summary": "一句话服务摘要，1-80 字符（注意不要超过 80 字！）",
      "category": "technology",
      "priceCents": 14900,
      "durationMinutes": 45,
      "deliverables": [
        "1-8 条具体可验收的交付物，每条不超过 300 字符"
      ],
      "audience": [
        "1-10 条适合对象描述"
      ],
      "notAudience": [
        "0-10 条不适合对象描述（例如：需要代写作业或论文的人）"
      ],
      "boundaries": [
        "仅提供架构思路梳理、代码走查与排障指导，不代写、不代做、不承诺保过结果"
      ],
      "excludedItems": [
        "不代写课程作业、毕业论文或商业外包全量代码"
      ],
      "processSteps": [
        "预约后提前发送背景资料或问题简述",
        "按约定时间进行 1v1 语音/屏幕共享交流并输出总结清单"
      ],
      "communicationHours": "例如：工作日 20:00-22:30，周末全天可约（最多 200 字符）",
      "faq": [
        {
          "question": "预约前需要准备什么？（最多 200 字符）",
          "answer": "简要整理当前卡点或简历初稿即可。（最多 1000 字符）"
        }
      ]
    }
  ]
}
```

## 3. 枚举值字典

- `experiences[].kind`：`education` | `project` | `competition` | `research` | `work` | `campus_work` | `portfolio` | `other`
- `experiences[].startDate` / `endDate`：`YYYY-MM`（如 `"2025-09"`）或 `null`（至今）
- `experiences[].visibility`：`public` | `after_reservation` | `private`
- `services[].category`：
  - `education`：学习 / 保研 / 考研 / 科研入门
  - `job`：求职 / 校招实习 / 模拟面试
  - `resume`：简历与文书精修
  - `competition`：数模 / 挑战杯 / ACM 等竞赛指导
  - `technology`：工程架构 / 代码走查 / AI 工具实战
  - `other`：其他合规经验交流
- `services[].priceCents`：以**人民币分**为单位的非负整数（例如 `0` = 免费，`9900` = ¥99，`19900` = ¥199）。
