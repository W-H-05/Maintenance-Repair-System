# MRS 校园报修系统

三端联动的校园后勤报修管理系统，支持师生报修、师傅接单、管理员调度。

## 项目结构

```
mrs/
├── mrs-server/          # 后端 API 服务 (Express + Node.js)
│   ├── src/
│   │   ├── server.js    # 主入口，API 路由
│   │   └── lib/         # 工具模块（认证、存储、视图、支付等）
│   ├── data/            # JSON 数据库（默认存储方式）
│   ├── mysql/           # MySQL 可选方案
│   └── scripts/         # 种子数据生成脚本
├── mrs-vue/             # 管理后台 (Vue 3 + Vite)
│   └── src/
│       ├── App.vue      # 主组件
│       ├── api.js       # API 请求封装
│       └── style.css    # 全局样式
├── mrs-wx-u/            # 师生端微信小程序
│   └── pages/           # 登录、首页、报修、工单、消息、个人中心
└── mrs-wx-s/            # 师傅端微信小程序
    └── pages/           # 工作台、工单池、我的工单、消息、个人中心
```

## 功能特性

| 角色 | 功能 |
|------|------|
| **师生** | 自主报修、查看工单、在线支付/线下支付、评价师傅、消息沟通 |
| **师傅** | 接单/抢单、报价、材料申领、完工提交、转单给其他师傅 |
| **管理员** | 工单调度、派单/改派、领料审批、退款审核、数据统计、Excel导出 |

## 快速开始

### 环境要求

- Node.js >= 18
- 微信开发者工具（运行小程序）

### 1. 启动后端

```bash
cd mrs-server
npm install
npm start
```

服务默认运行在 `http://127.0.0.1:3007`。

### 2. 启动管理后台

```bash
cd mrs-vue
npm install
npm run dev
```

默认访问 `http://127.0.0.1:5173`。

### 3. 运行小程序

用微信开发者工具分别导入 `mrs-wx-u`（师生端）和 `mrs-wx-s`（师傅端）目录。

### 默认账号

| 角色 | 账号 | 密码 |
|------|------|------|
| 管理员 | admin | admin123 |

师生和师傅账号通过种子数据生成，或在小程序中微信登录自动创建。

## 环境变量

复制 `mrs-server/.env.example` 为 `mrs-server/.env`，按需填写：

```bash
cp mrs-server/.env.example mrs-server/.env
```

| 变量 | 说明 | 必填 |
|------|------|------|
| `WECHAT_PAY_*` | 微信支付 V3 配置 | 否 |
| `WECHAT_USER_*` | 师生端小程序 AppID/Secret | 否 |
| `WECHAT_TECH_*` | 师傅端小程序 AppID/Secret | 否 |
| `MYSQL_*` | MySQL 数据库配置 | 否 |

> 不填微信相关配置时，系统使用 JSON 文件存储，支付功能不可用，但仍可正常体验核心流程。

## 技术栈

- **后端**: Express + Node.js，JSON 文件存储（可选 MySQL）
- **管理后台**: Vue 3 + Vite
- **小程序**: 原生微信小程序框架