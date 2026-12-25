# HTZK 学习考试平台

面向企业内部员工的一站式 **在线学习、正式考试与公文阅读** 平台。

项目包含三端：

- **员工端**：微信小程序，支持微信登录、工号 + 姓名绑定、分类练习、错题本、正式考试、成绩查询、公文阅读与收藏。
- **管理端**：React + Ant Design 管理后台，覆盖组织员工、题库、组卷、考试发布、阅卷、公文管理、权限与审计。
- **服务端**：NestJS + TypeORM + MySQL 8 提供统一 REST API，支持 JWT 鉴权、RBAC 权限、自动判分、考试快照与私有文件访问控制。

## 功能特性

### 微信小程序（员工端）

- 微信一键登录，首次使用通过「工号 + 姓名」绑定员工身份
- 题库分类浏览与名称搜索，支持分类题库直接练习
- 顺序练习 / 随机练习，支持断点续练
- 答题即时判分并展示标准答案与解析
- 答题卡、题号状态统计、左右滑动切换题目
- 错题本与题目收藏
- 考试列表（进行中 / 未开始 / 已结束）、考试倒计时、自动保存与自动交卷
- 成绩记录、成绩详情与答案解析
- 公文的搜索、分类浏览、受控预览/下载、收藏与「我的公文」
- 我的成绩与个人中心
- 微信分享给好友与分享到朋友圈

### 管理后台

- 工作台数据概览与图表统计
- 组织管理：部门、员工档案、员工批量导入
- 题库管理：题目分类、单选/多选/判断/问答题目、题目批量导入
- 试卷管理：组卷、试卷明细与发布状态管理
- 考试管理：考试创建、发布、时间范围、考试范围与统计
- 阅卷中心：客观题自动判分、主观题匿名阅卷、改分记录
- 公文管理：公文分类、发布、授权范围、公文附件上传与导入
- 系统管理：管理员、角色权限、系统配置、审计日志、登录日志、导入导出任务

### 服务端

- NestJS 模块化 REST API，统一 `/api` 前缀
- JWT 身份认证，管理端与员工端令牌分离
- 基于角色的权限控制（RBAC）
- 试卷快照与考试作答数据持久化
- 客观题自动判分，问答题人工阅卷
- 员工、题目批量导入与数据导出任务
- 公文私有文件存储与短时效文件访问凭证
- 全局异常处理、统一响应结构与请求追踪 ID
- 操作审计日志与管理员登录日志

## 技术栈

| 模块 | 技术 |
| --- | --- |
| 微信小程序 | Taro 4、React 18、TypeScript、Sass |
| 管理后台 | React 18、Vite 5、TypeScript、Ant Design 5、ECharts、Axios |
| 服务端 | NestJS 10、TypeORM 0.3、MySQL 8.0、JWT、bcryptjs、class-validator |
| 文件与导入 | 本地私有文件存储、Excel 批量导入导出 |
| 部署 | Nginx、Node.js、systemd、HTTPS |

## 系统架构

```mermaid
flowchart LR
  MP[微信小程序员工端] -->|HTTPS /api| N[Nginx]
  ADMIN[React 管理后台] -->|HTTPS /api| N
  N --> API[NestJS API 服务]
  API --> DB[(MySQL 8)]
  API --> FS[(私有文件存储)]
```

## 项目结构

```text
.
├── src/                         # 微信小程序源码（Taro + React）
│   ├── pages/                   # 页面：首页、学习、练习、考试、公文、个人中心等
│   ├── services/                # 接口封装、请求拦截、类型定义
│   ├── hooks/                   # 分享等通用 Hook
│   ├── styles/                  # 全局样式变量
│   └── utils/                   # 日期格式化等工具
├── admin/                       # 管理后台源码（React + Vite + Ant Design）
│   └── src/
│       ├── api/                 # 后台接口封装
│       ├── layouts/             # 管理后台布局
│       ├── pages/               # 各业务模块页面
│       └── components/          # 通用组件
├── server/                      # 后端服务（NestJS + TypeORM）
│   ├── src/
│   │   ├── modules/             # auth / org / question / practice / exam / document / system
│   │   ├── common/              # 异常过滤器、响应拦截、工具函数
│   │   ├── config/              # 数据库、存储配置
│   │   └── scripts/             # 管理员初始化脚本
│   ├── test/                    # 服务端测试
│   └── .env.example             # 环境变量示例
├── docs/
│   └── database-schema.sql      # MySQL 数据库建表脚本
├── config/                      # Taro 构建配置
├── types/                       # 小程序全局类型声明
├── PRD.md                       # 产品需求文档
└── package.json                 # 小程序根项目配置
```

## 快速开始

### 环境要求

- Node.js 20 LTS（建议）
- npm 10+
- MySQL 8.0
- 微信开发者工具（运行小程序）
- 可选：Nginx（生产部署）

### 1. 初始化数据库

创建数据库并导入表结构：

```bash
mysql -u root -p -e "CREATE DATABASE htzk DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p htzk < docs/database-schema.sql
```

### 2. 启动后端服务

```bash
cd server
npm install
cp .env.example .env
```

编辑 `server/.env`，至少填写数据库连接与 `JWT_SECRET`；如需微信登录，再填写 `WECHAT_APPID`、`WECHAT_SECRET`。

初始化管理员账号（必须显式设置密码）：

```bash
SEED_ADMIN_PASSWORD="请替换为强密码" npm run seed:admin
```

Windows PowerShell：

```powershell
$env:SEED_ADMIN_PASSWORD="请替换为强密码"
npm run seed:admin
```

启动开发服务：

```bash
npm run start:dev
```

健康检查：

```text
GET http://127.0.0.1:3000/api/health
```

### 3. 启动管理后台

```bash
cd admin
npm install
npm run dev
```

浏览器访问 `http://localhost:5173`。开发环境下 Vite 会将 `/api` 代理到 `http://127.0.0.1:3000`。

生产构建：

```bash
npm run build
```

构建产物位于 `admin/dist/`。

### 4. 运行微信小程序

```bash
# 根目录执行
npm install
npm run dev:weapp
```

或执行完整构建：

```bash
npm run build:weapp
```

构建产物位于 `dist/`，使用微信开发者工具导入项目根目录即可预览。首次运行前：

1. 在 `project.config.json` 中替换为自己的小程序 AppID；
2. 在 `src/services/request.ts` 中将 `API_BASE` 修改为自己的后端 HTTPS 地址；
3. 本地调试 HTTP 接口时，可在微信开发者工具中关闭「校验合法域名」；
4. 体验版/正式版需在微信公众平台配置 request 与 downloadFile 合法域名。

## 环境变量说明

后端配置示例见 [`server/.env.example`](server/.env.example)，常用配置项：

| 变量 | 说明 |
| --- | --- |
| `PORT` | 服务监听端口，默认 `3000` |
| `API_PREFIX` | 全局接口前缀，默认 `api` |
| `CORS_ORIGIN` | 允许跨域的管理后台来源，多个用逗号分隔 |
| `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | MySQL 连接配置 |
| `DB_SYNCHRONIZE` | 是否自动同步表结构，生产环境保持 `false` |
| `JWT_SECRET` | JWT 签名密钥，生产环境务必使用随机长字符串 |
| `WECHAT_APPID` / `WECHAT_SECRET` | 微信小程序登录凭据 |
| `UPLOAD_DIR` | 私有文件存储目录，默认 `storage` |
| `FILE_TICKET_TTL_SECONDS` | 公文临时访问凭证有效期（秒） |
| `EXAM_AUTO_SUBMIT_ENABLED` / `EXAM_AUTO_SUBMIT_INTERVAL_MS` | 考试到期自动交卷扫描配置 |
| `PRACTICE_MAX_QUESTIONS` | 单次练习最大题目数 |
| `SEED_ADMIN_ACCOUNT` / `SEED_ADMIN_PASSWORD` / `SEED_ADMIN_NAME` | 初始化管理员脚本参数 |

> 不要将 `server/.env`、`.env.local`、密钥文件、数据库备份或 `server/storage/` 提交到 Git 仓库。

## API 约定

- 统一前缀：`/api`
- 响应结构：

```json
{
  "code": 0,
  "message": "success",
  "data": {},
  "requestId": "..."
}
```

- 鉴权方式：请求头携带 `Authorization: Bearer <token>`
- 管理端与员工端使用不同的登录接口和令牌类型
- 分页接口统一返回 `items`、`total`、`page`、`pageSize`

## 部署说明

1. 构建后端并执行 `npm run start:prod`（或使用 systemd / PM2 守护进程）；
2. 构建管理后台，将 `admin/dist/` 交给 Nginx 托管；
3. Nginx 将 `/api` 反向代理到后端服务，并配置 HTTPS 证书；
4. 在微信公众平台配置服务器域名为 `https://你的域名`；
5. 确保 MySQL、`server/storage/` 与 `server/.env` 不在公网直接暴露，并配置定期备份。

## 安全说明

- 生产环境务必修改默认配置，使用强密码与随机 `JWT_SECRET`
- 管理后台按角色分配最小权限，定期检查审计日志与登录日志
- 公文文件通过短时效凭证访问，不暴露永久公开地址
- 员工导入、题目导入与公文附件限制文件大小和行数
- 仓库已忽略 `.env`、私有密钥、上传目录和构建产物

## 贡献

欢迎提交 Issue 和 Pull Request。提交代码前请确保：

- 不包含真实员工信息、手机号、考试数据或生产环境密钥
- 后端执行 `npm run typecheck`
- 管理后台与小程序构建通过

## 许可证

本项目暂未指定开源许可证。如需使用、分发或二次开发，请先联系项目作者。
