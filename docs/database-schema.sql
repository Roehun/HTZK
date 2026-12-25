-- =====================================================================
-- HTZK 员工考试题库与公文查看平台 — 后端数据库表结构
-- 数据库：MySQL 8.0 / InnoDB / utf8mb4_0900_ai_ci
-- 对应文档：PRD V1.4
-- 生成日期：2026-12-20
-- =====================================================================
--
-- 【设计约定】
-- 1. 主键统一 BIGINT UNSIGNED AUTO_INCREMENT，业务编号用唯一索引约束。
-- 2. 时间统一 DATETIME(3)，数据库内保存 UTC，展示层转换为 Asia/Shanghai。
-- 3. 状态字段统一 TINYINT UNSIGNED，1 表示正常/启用，0 表示停用，其他状态见列注释。
-- 4. 不建物理外键：关联完整性由应用层事务保证，所有外键列均建索引，
--    避免软删除与历史数据归档时被外键阻塞。
-- 5. 题目、试卷、公文、成绩等历史数据禁止物理删除；员工、题目、公文使用 status 控制。
-- 6. 试卷快照（paper_snapshot）与作答快照（exam_attempt.content_snapshot）
--    保证历史考试可追溯：原题被修改不影响已发生的考试。
-- 7. 标准答案只存在于服务端表内，任何面向员工的查询不得 join 出答案字段。
-- 8. 三个"唯一但允许历史"的场景（微信绑定、员工微信、阅卷任务）使用
--    STORED 生成列 + 唯一索引实现"仅有效记录唯一"。
-- 9. employee.phone 允许重复，不参与唯一校验；员工微信绑定一律以
--    employee_no + name（工号 + 姓名，已确认口径）校验身份，手机号仅作为联系方式。
-- =====================================================================

-- CREATE DATABASE IF NOT EXISTS htzk DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
-- USE htzk;

SET NAMES utf8mb4;

-- =====================================================================
-- 一、组织与身份
-- =====================================================================

DROP TABLE IF EXISTS department;
CREATE TABLE department (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  parent_id   BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '上级部门ID，0为根部门',
  name        VARCHAR(100)    NOT NULL                COMMENT '部门名称',
  code        VARCHAR(64)     NULL                    COMMENT '部门编码，可对接外部系统',
  sort_no     INT             NOT NULL DEFAULT 0       COMMENT '同级排序号',
  status      TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1启用 0停用',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_code (code),
  KEY idx_parent_sort (parent_id, sort_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='部门';

DROP TABLE IF EXISTS employee;
CREATE TABLE employee (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  employee_no   VARCHAR(64)     NOT NULL                COMMENT '工号，企业内唯一',
  name          VARCHAR(64)     NOT NULL                COMMENT '姓名',
  phone         VARCHAR(20)     NOT NULL                COMMENT '手机号，仅作联系方式（绑定使用工号+姓名，不使用手机号）；允许重复（如返聘、共用号码）',
  department_id BIGINT UNSIGNED NOT NULL                COMMENT '所属部门ID',
  position      VARCHAR(100)    NULL                    COMMENT '岗位',
  status        TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1在职 0停用（停用后禁止登录与业务请求）',
  data_source   VARCHAR(32)     NOT NULL DEFAULT 'IMPORT' COMMENT '数据来源：MANUAL手工 IMPORT导入 HR系统同步',
  synced_at     DATETIME(3)     NULL                    COMMENT '最近一次与来源系统同步时间',
  remark        VARCHAR(500)    NULL                    COMMENT '备注',
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_employee_no (employee_no),
  KEY idx_phone (phone),
  KEY idx_department (department_id, status),
  KEY idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='员工';

DROP TABLE IF EXISTS employee_wechat_binding;
CREATE TABLE employee_wechat_binding (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  employee_id        BIGINT UNSIGNED NOT NULL                COMMENT '员工ID',
  open_id            VARCHAR(64)     NOT NULL                COMMENT '微信 openid',
  union_id           VARCHAR(64)     NULL                    COMMENT '微信 unionid，存在时用于跨应用身份识别',
  status             TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1有效 0已解绑',
  bound_at           DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '绑定时间',
  unbound_at         DATETIME(3)     NULL                    COMMENT '解绑时间',
  unbind_reason      VARCHAR(200)    NULL                    COMMENT '解绑原因，如员工换微信',
  -- 仅"有效"记录参与唯一约束，允许员工解绑后重新绑定并保留历史
  active_employee_id BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status = 1 THEN employee_id ELSE NULL END) STORED,
  active_open_id     VARCHAR(64)     GENERATED ALWAYS AS (CASE WHEN status = 1 THEN open_id ELSE NULL END) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uk_active_employee (active_employee_id),
  UNIQUE KEY uk_active_open_id (active_open_id),
  KEY idx_employee (employee_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='员工微信绑定关系';

DROP TABLE IF EXISTS admin_user;
CREATE TABLE admin_user (
  id                   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  account              VARCHAR(64)     NOT NULL                COMMENT '登录账号',
  password_hash        VARCHAR(255)    NOT NULL                COMMENT '密码哈希（bcrypt/argon2），禁止存明文',
  name                 VARCHAR(64)     NOT NULL                COMMENT '姓名',
  phone                VARCHAR(20)     NULL                    COMMENT '手机号',
  status               TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1启用 0停用',
  must_change_password TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '是否需强制修改初始密码：1是 0否',
  last_login_at        DATETIME(3)     NULL                    COMMENT '最后登录时间',
  last_login_ip        VARCHAR(45)     NULL                    COMMENT '最后登录IP，兼容IPv6',
  created_at           DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at           DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_account (account),
  KEY idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='后台管理员';

DROP TABLE IF EXISTS role;
CREATE TABLE role (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  code       VARCHAR(32)     NOT NULL                COMMENT '角色编码：SYSTEM_ADMIN EXAM_ADMIN DOC_ADMIN GRADER',
  name       VARCHAR(64)     NOT NULL                COMMENT '角色名称',
  remark     VARCHAR(200)    NULL                    COMMENT '说明',
  created_at DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='后台角色';

DROP TABLE IF EXISTS admin_user_role;
CREATE TABLE admin_user_role (
  admin_user_id BIGINT UNSIGNED NOT NULL COMMENT '管理员ID',
  role_id       BIGINT UNSIGNED NOT NULL COMMENT '角色ID',
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (admin_user_id, role_id),
  KEY idx_role (role_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='管理员与角色关联（一人可多角色，权限取并集）';

DROP TABLE IF EXISTS phone_change_log;
CREATE TABLE phone_change_log (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  employee_id      BIGINT UNSIGNED NOT NULL                COMMENT '员工ID',
  old_phone_masked VARCHAR(20)     NULL                    COMMENT '原手机号脱敏值，如 138****8000',
  new_phone        VARCHAR(20)     NOT NULL                COMMENT '新手机号',
  verify_result    TINYINT UNSIGNED NOT NULL               COMMENT '验证结果：1成功 0失败',
  source           VARCHAR(32)     NOT NULL DEFAULT 'MINIAPP' COMMENT '变更来源：MINIAPP ADMIN',
  ip               VARCHAR(45)     NULL                    COMMENT '请求IP',
  created_at       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_employee_time (employee_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='员工手机号变更记录';

-- =====================================================================
-- 二、题库与题目
-- =====================================================================

DROP TABLE IF EXISTS question_category;
CREATE TABLE question_category (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  parent_id  BIGINT UNSIGNED NOT NULL DEFAULT 0       COMMENT '上级分类ID，0为根',
  name       VARCHAR(100)    NOT NULL                COMMENT '分类名称',
  sort_no    INT             NOT NULL DEFAULT 0       COMMENT '排序号',
  status     TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1启用 0停用',
  created_at DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_parent_sort (parent_id, sort_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='题库分类';

DROP TABLE IF EXISTS question;
CREATE TABLE question (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  category_id   BIGINT UNSIGNED NOT NULL                COMMENT '所属分类ID',
  type          TINYINT UNSIGNED NOT NULL                COMMENT '题型：1单选 2多选 3判断 4填空 5问答',
  stem          TEXT            NOT NULL                COMMENT '题干',
  difficulty    TINYINT UNSIGNED NOT NULL DEFAULT 2      COMMENT '难度：1易 2中 3难',
  standard_answer JSON          NULL                    COMMENT '标准答案：单选"A"、多选["A","C"]、判断"true"/"false"；填空与问答不使用此字段',
  analysis      TEXT            NULL                    COMMENT '答案解析，考试未开放时不得下发',
  blank_count   TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '填空题空数，非填空题为0',
  score_suggest DECIMAL(6,2)    NULL                    COMMENT '建议分值，组卷时可覆盖',
  sort_no       INT             NOT NULL DEFAULT 0       COMMENT '分类内顺序练习排序号（Q-09），未设置时按导入顺序补位',
  status        TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1启用 0停用（已被试卷引用时不可物理删除）',
  source        VARCHAR(32)     NOT NULL DEFAULT 'MANUAL' COMMENT '来源：MANUAL手工 IMPORT导入',
  created_by    BIGINT UNSIGNED NULL                    COMMENT '创建人（管理员ID）',
  updated_by    BIGINT UNSIGNED NULL                    COMMENT '最后修改人（管理员ID）',
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_category_sort (category_id, sort_no),
  KEY idx_type_status (type, status),
  KEY idx_difficulty (difficulty),
  KEY idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='题目';

DROP TABLE IF EXISTS question_option;
CREATE TABLE question_option (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  question_id BIGINT UNSIGNED NOT NULL                COMMENT '题目ID',
  option_key  CHAR(1)         NOT NULL                COMMENT '选项标识：A/B/C/D',
  content     VARCHAR(1000)   NOT NULL                COMMENT '选项内容',
  sort_no     INT             NOT NULL DEFAULT 0       COMMENT '展示顺序',
  is_correct  TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '是否正确答案：1是 0否',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_question_key (question_id, option_key),
  KEY idx_question (question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='选择题选项';

DROP TABLE IF EXISTS question_blank_answer;
CREATE TABLE question_blank_answer (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  question_id        BIGINT UNSIGNED NOT NULL                COMMENT '题目ID（type=4）',
  blank_index        TINYINT UNSIGNED NOT NULL                COMMENT '第几空，从1开始',
  acceptable_answers JSON            NOT NULL                COMMENT '该空可接受的答案数组，如 ["法定代表人","法人代表"]',
  score              DECIMAL(6,2)    NOT NULL DEFAULT 0       COMMENT '该空分值，各空之和应等于题目分值',
  case_sensitive     TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '英文是否区分大小写：1区分 0不区分',
  created_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_question_blank (question_id, blank_index)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='填空题逐空答案（Q-07 按空判分依据）';

DROP TABLE IF EXISTS question_rubric;
CREATE TABLE question_rubric (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  question_id BIGINT UNSIGNED NOT NULL                COMMENT '题目ID（type=5）',
  content     VARCHAR(500)    NOT NULL                COMMENT '评分要点描述',
  score       DECIMAL(6,2)    NOT NULL                COMMENT '该要点分值',
  sort_no     INT             NOT NULL DEFAULT 0       COMMENT '排序号',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_question_sort (question_id, sort_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='问答题评分要点（Q-08）';

-- =====================================================================
-- 三、试卷、考试与阅卷
-- =====================================================================

DROP TABLE IF EXISTS paper;
CREATE TABLE paper (
  id                      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  name                    VARCHAR(200)    NOT NULL                COMMENT '试卷名称',
  description             TEXT            NULL                    COMMENT '试卷说明',
  compose_type            TINYINT UNSIGNED NOT NULL                COMMENT '组卷方式：1手工 2随机',
  enabled_types           JSON            NOT NULL                COMMENT '启用的题型白名单，如 [1,2,3,4,5]',
  question_count          INT             NOT NULL DEFAULT 0       COMMENT '题目数量',
  total_score             DECIMAL(8,2)    NOT NULL DEFAULT 0       COMMENT '试卷总分',
  multi_choice_strategy   TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '多选判分策略：1全对得分 2半分制',
  blank_ignore_case       TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '填空默认忽略英文大小写：1是 0否',
  status                  TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1草稿 2已发布 3停用',
  version                 INT             NOT NULL DEFAULT 1       COMMENT '试卷版本号，题目变更时递增',
  created_by              BIGINT UNSIGNED NULL                    COMMENT '创建人（管理员ID）',
  created_at              DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at              DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='试卷';

DROP TABLE IF EXISTS paper_question;
CREATE TABLE paper_question (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  paper_id    BIGINT UNSIGNED NOT NULL                COMMENT '试卷ID',
  question_id BIGINT UNSIGNED NOT NULL                COMMENT '题目ID',
  score       DECIMAL(6,2)    NOT NULL                COMMENT '本卷中该题分值',
  sort_no     INT             NOT NULL DEFAULT 0       COMMENT '题目顺序',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_paper_question (paper_id, question_id),
  KEY idx_paper_sort (paper_id, sort_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='试卷题目关联（同一题不得重复入卷）';

DROP TABLE IF EXISTS paper_snapshot;
CREATE TABLE paper_snapshot (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  paper_id       BIGINT UNSIGNED NOT NULL                COMMENT '试卷ID',
  version        INT             NOT NULL                COMMENT '快照对应的试卷版本',
  content        JSON            NOT NULL                COMMENT '完整快照：题目、选项、答案、填空答案、评分要点、分值、顺序',
  question_count INT             NOT NULL DEFAULT 0       COMMENT '题目数量',
  total_score    DECIMAL(8,2)    NOT NULL DEFAULT 0       COMMENT '总分',
  checksum       CHAR(64)        NOT NULL                COMMENT '内容SHA-256，用于校验快照未被篡改',
  created_by     BIGINT UNSIGNED NULL                    COMMENT '创建人',
  created_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_paper_version (paper_id, version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='试卷快照（PAPER-04，发布后原题修改不影响历史考试）';

DROP TABLE IF EXISTS exam;
CREATE TABLE exam (
  id                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  name                   VARCHAR(200)    NOT NULL                COMMENT '考试名称',
  description            TEXT            NULL                    COMMENT '考试说明',
  paper_id               BIGINT UNSIGNED NOT NULL                COMMENT '试卷ID',
  paper_snapshot_id      BIGINT UNSIGNED NOT NULL                COMMENT '发布时锁定的试卷快照ID',
  start_at               DATETIME(3)     NOT NULL                COMMENT '开考时间',
  end_at                 DATETIME(3)     NOT NULL                COMMENT '结束时间',
  duration_minutes       INT             NOT NULL                COMMENT '考试时长（分钟）',
  attempt_limit          SMALLINT UNSIGNED NOT NULL DEFAULT 1     COMMENT '允许作答次数',
  pass_score             DECIMAL(8,2)    NOT NULL                COMMENT '及格分',
  shuffle_question       TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '题目乱序：1是 0否',
  shuffle_option         TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '选项乱序：1是 0否',
  score_visible_strategy TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '成绩展示策略：1交卷显示客观分 2发布后显示总分',
  analysis_open_type     TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '解析开放方式：1考试结束后 2成绩发布后 3指定时间',
  analysis_open_at       DATETIME(3)     NULL                    COMMENT '指定开放解析时间（type=3时生效）',
  need_grading           TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '是否含主观题，需人工阅卷：1是 0否',
  status                 TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1草稿 2已发布 3已结束 4已关闭',
  published_at           DATETIME(3)     NULL                    COMMENT '发布时间',
  closed_at              DATETIME(3)     NULL                    COMMENT '强制关闭时间',
  created_by             BIGINT UNSIGNED NULL                    COMMENT '创建人',
  created_at             DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at             DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_status_time (status, start_at),
  KEY idx_paper (paper_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='正式考试';

DROP TABLE IF EXISTS exam_scope;
CREATE TABLE exam_scope (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  exam_id          BIGINT UNSIGNED NOT NULL                COMMENT '考试ID',
  scope_type       TINYINT UNSIGNED NOT NULL                COMMENT '范围类型：1全体员工 2指定部门 3指定员工',
  target_id        BIGINT UNSIGNED NOT NULL DEFAULT 0       COMMENT '部门ID或员工ID，全员时为0',
  include_children TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '部门范围是否含下级：1含 0不含',
  created_at       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_exam (exam_id),
  KEY idx_target (scope_type, target_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='考试参考范围（EXAM-04）';

DROP TABLE IF EXISTS exam_attempt;
CREATE TABLE exam_attempt (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  exam_id               BIGINT UNSIGNED NOT NULL                COMMENT '考试ID',
  employee_id           BIGINT UNSIGNED NOT NULL                COMMENT '员工ID',
  attempt_no            SMALLINT UNSIGNED NOT NULL DEFAULT 1     COMMENT '第几次作答，从1开始',
  content_snapshot      JSON            NOT NULL                COMMENT '本次下发试卷快照：按抽取/乱序后的题目与选项顺序',
  started_at            DATETIME(3)     NOT NULL                COMMENT '开始作答时间',
  deadline_at           DATETIME(3)     NOT NULL                COMMENT '本次作答截止时间',
  submitted_at          DATETIME(3)     NULL                    COMMENT '交卷时间',
  duration_seconds      INT UNSIGNED    NULL                    COMMENT '实际用时（秒）',
  status                TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1进行中 2待阅卷 3阅卷中 4已出分 5已发布 6已作废',
  objective_score       DECIMAL(8,2)    NOT NULL DEFAULT 0       COMMENT '客观题与填空题得分',
  subjective_score      DECIMAL(8,2)    NULL                    COMMENT '主观题得分，阅卷完成后写入',
  total_score           DECIMAL(8,2)    NULL                    COMMENT '总分，阅卷完成后计算',
  is_pass               TINYINT UNSIGNED NULL                    COMMENT '是否及格：1是 0否，阅卷完成后计算',
  auto_submitted        TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '是否到期自动交卷：1是 0否',
  graded_at             DATETIME(3)     NULL                    COMMENT '阅卷完成时间',
  published_at          DATETIME(3)     NULL                    COMMENT '成绩发布时间',
  created_at            DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at            DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_exam_employee_attempt (exam_id, employee_id, attempt_no),
  KEY idx_employee (employee_id, exam_id),
  KEY idx_status (status),
  KEY idx_published (exam_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='考试作答记录（交卷幂等由唯一索引保证）';

DROP TABLE IF EXISTS exam_answer;
CREATE TABLE exam_answer (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  attempt_id    BIGINT UNSIGNED NOT NULL                COMMENT '作答记录ID',
  question_id   BIGINT UNSIGNED NOT NULL                COMMENT '题目ID',
  question_type TINYINT UNSIGNED NOT NULL                COMMENT '题型冗余，避免统计时回查题目',
  answer        JSON            NULL                    COMMENT '员工答案：选项/填空多值/问答文本',
  max_score     DECIMAL(6,2)    NOT NULL                COMMENT '本题满分',
  score         DECIMAL(6,2)    NOT NULL DEFAULT 0      COMMENT '本题得分',
  is_correct    TINYINT UNSIGNED NULL                    COMMENT '是否正确：1对 0错，主观题为空',
  grading_status TINYINT UNSIGNED NOT NULL DEFAULT 0     COMMENT '阅卷状态：0无需阅卷 1待阅卷 2已阅卷',
  answered_at   DATETIME(3)     NULL                    COMMENT '最近作答时间',
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_attempt_question (attempt_id, question_id),
  KEY idx_grading_status (grading_status),
  KEY idx_question (question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='作答明细';

DROP TABLE IF EXISTS grading_task;
CREATE TABLE grading_task (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  attempt_id      BIGINT UNSIGNED NOT NULL                COMMENT '作答记录ID',
  exam_id         BIGINT UNSIGNED NOT NULL                COMMENT '考试ID，便于按考试统计进度',
  question_id     BIGINT UNSIGNED NOT NULL                COMMENT '题目ID',
  exam_answer_id  BIGINT UNSIGNED NOT NULL                COMMENT '作答明细ID',
  grader_admin_id BIGINT UNSIGNED NULL                    COMMENT '阅卷员ID，未分配时为空',
  status          TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1待分配 2待阅卷 3已阅卷 4已作废',
  deadline_at     DATETIME(3)     NULL                    COMMENT '阅卷截止时间',
  assigned_at     DATETIME(3)     NULL                    COMMENT '分配时间',
  submitted_at    DATETIME(3)     NULL                    COMMENT '提交评分时间',
  created_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_exam_answer (exam_answer_id),
  KEY idx_grader_status (grader_admin_id, status),
  KEY idx_exam_status (exam_id, status),
  KEY idx_attempt (attempt_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='阅卷任务（GRADE-01/02）';

DROP TABLE IF EXISTS grading_record;
CREATE TABLE grading_record (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  grading_task_id BIGINT UNSIGNED NOT NULL                COMMENT '阅卷任务ID',
  attempt_id      BIGINT UNSIGNED NOT NULL                COMMENT '作答记录ID',
  question_id     BIGINT UNSIGNED NOT NULL                COMMENT '题目ID',
  rubric_scores   JSON            NULL                    COMMENT '各评分要点得分，如 [{"rubric_id":1,"score":3}]',
  total_score      DECIMAL(6,2)    NOT NULL                COMMENT '本题最终得分',
  grading_comment  VARCHAR(1000)   NULL                    COMMENT '阅卷评语',
  grader_admin_id BIGINT UNSIGNED NOT NULL                COMMENT '阅卷员ID',
  submitted_at    DATETIME(3)     NOT NULL                COMMENT '提交时间',
  created_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_task (grading_task_id),
  KEY idx_attempt (attempt_id),
  KEY idx_grader (grader_admin_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='阅卷评分记录（GRADE-04/05）';

DROP TABLE IF EXISTS grade_revision;
CREATE TABLE grade_revision (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  grading_record_id BIGINT UNSIGNED NOT NULL                COMMENT '阅卷记录ID',
  attempt_id        BIGINT UNSIGNED NOT NULL                COMMENT '作答记录ID',
  question_id       BIGINT UNSIGNED NOT NULL                COMMENT '题目ID',
  original_score    DECIMAL(6,2)    NOT NULL                COMMENT '改分前分数',
  revised_score     DECIMAL(6,2)    NOT NULL                COMMENT '改分后分数',
  reason            VARCHAR(500)    NOT NULL                COMMENT '改分原因，必填',
  operator_admin_id BIGINT UNSIGNED NOT NULL                COMMENT '操作人（考试管理员或系统管理员）',
  created_at        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_attempt (attempt_id),
  KEY idx_record (grading_record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='成绩改分留痕（GRADE-07）';

-- =====================================================================
-- 四、练习与学习簿
-- =====================================================================

DROP TABLE IF EXISTS practice_session;
CREATE TABLE practice_session (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  employee_id    BIGINT UNSIGNED NOT NULL                COMMENT '员工ID',
  mode           TINYINT UNSIGNED NOT NULL                COMMENT '练习模式：1顺序练习 2随机练习',
  category_id    BIGINT UNSIGNED NULL                    COMMENT '练习范围分类，为空表示全部',
  paper_id       BIGINT UNSIGNED NULL                    COMMENT '练习范围题库（试卷）ID，为空表示按分类或全部题目',
  difficulty     TINYINT UNSIGNED NULL                    COMMENT '难度筛选，为空表示不限',
  question_ids   JSON            NOT NULL                COMMENT '本次练习题目ID有序数组',
  question_count INT             NOT NULL DEFAULT 0       COMMENT '题目数量',
  correct_count  INT             NOT NULL DEFAULT 0       COMMENT '答对数量',
  score          DECIMAL(6,2)    NULL                    COMMENT '本次得分',
  status         TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1进行中 2已提交 3已放弃',
  submitted_at   DATETIME(3)     NULL                    COMMENT '提交时间',
  created_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_employee_time (employee_id, created_at),
  KEY idx_mode (mode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='练习记录（LEARN-01）';

DROP TABLE IF EXISTS practice_answer;
CREATE TABLE practice_answer (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  session_id  BIGINT UNSIGNED NOT NULL                COMMENT '练习记录ID',
  employee_id BIGINT UNSIGNED NOT NULL                COMMENT '员工ID，冗余便于错题连对统计',
  question_id BIGINT UNSIGNED NOT NULL                COMMENT '题目ID',
  answer      JSON            NULL                    COMMENT '员工答案',
  is_correct  TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '是否正确：1对 0错',
  score       DECIMAL(6,2)    NOT NULL DEFAULT 0       COMMENT '本题得分',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_session (session_id),
  KEY idx_employee_question (employee_id, question_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='练习作答明细（错题与连对次数计算依据）';

DROP TABLE IF EXISTS practice_progress;
CREATE TABLE practice_progress (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  employee_id      BIGINT UNSIGNED NOT NULL                COMMENT '员工ID',
  category_id      BIGINT UNSIGNED NOT NULL DEFAULT 0       COMMENT '分类ID，0表示全部题目',
  paper_id         BIGINT UNSIGNED NOT NULL DEFAULT 0       COMMENT '题库（试卷）ID，0表示按分类练习',
  last_question_id BIGINT UNSIGNED NULL                    COMMENT '上次练到的题目ID',
  last_position    INT             NOT NULL DEFAULT 0       COMMENT '已练到第几题（从1开始，0表示未开始）',
  completed_count  INT             NOT NULL DEFAULT 0       COMMENT '累计已完成题目数',
  last_practiced_at DATETIME(3)    NULL                    COMMENT '最近练习时间',
  created_at       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_employee_category (employee_id, category_id, paper_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='顺序练习断点进度（LEARN-03）';

DROP TABLE IF EXISTS wrong_question;
CREATE TABLE wrong_question (
  id                        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  employee_id               BIGINT UNSIGNED NOT NULL                COMMENT '员工ID',
  question_id               BIGINT UNSIGNED NOT NULL                COMMENT '题目ID',
  wrong_count               INT UNSIGNED    NOT NULL DEFAULT 1       COMMENT '累计答错次数',
  consecutive_correct_count INT UNSIGNED    NOT NULL DEFAULT 0       COMMENT '连续答对次数，答错一次清零',
  last_wrong_at             DATETIME(3)     NOT NULL                COMMENT '最近答错时间',
  last_correct_at           DATETIME(3)     NULL                    COMMENT '最近答对时间',
  mastered                  TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '是否已掌握：1是 0否',
  mastered_at               DATETIME(3)     NULL                    COMMENT '标记已掌握时间',
  source                    TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '最近错误来源：1练习 2考试',
  status                    TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1在错题本中 0已移出',
  created_at                DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at                DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_employee_question (employee_id, question_id),
  KEY idx_employee_status (employee_id, status, last_wrong_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='错题本（LEARN-04/05）';

DROP TABLE IF EXISTS favorite_question;
CREATE TABLE favorite_question (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  employee_id BIGINT UNSIGNED NOT NULL                COMMENT '员工ID',
  question_id BIGINT UNSIGNED NOT NULL                COMMENT '题目ID',
  source      VARCHAR(32)     NOT NULL DEFAULT 'PRACTICE' COMMENT '收藏来源：PRACTICE练习 RESULT结果页',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_employee_question (employee_id, question_id),
  KEY idx_employee_time (employee_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='题目收藏（LEARN-06，与错题本状态互不影响）';

-- =====================================================================
-- 五、公文
-- =====================================================================

DROP TABLE IF EXISTS favorite_document;
CREATE TABLE favorite_document (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  employee_id BIGINT UNSIGNED NOT NULL                COMMENT '员工ID',
  document_id BIGINT UNSIGNED NOT NULL                COMMENT '公文ID',
  created_at  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_employee_document (employee_id, document_id),
  KEY idx_employee_time (employee_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='公文收藏';

DROP TABLE IF EXISTS document_category;
CREATE TABLE document_category (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  name       VARCHAR(100)    NOT NULL                COMMENT '分类名称',
  sort_no    INT             NOT NULL DEFAULT 0       COMMENT '排序号',
  status     TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1启用 0停用',
  created_at DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_sort (sort_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='公文分类';

DROP TABLE IF EXISTS document;
CREATE TABLE document (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  category_id     BIGINT UNSIGNED NOT NULL                COMMENT '分类ID',
  title           VARCHAR(300)    NOT NULL                COMMENT '公文标题',
  doc_no          VARCHAR(100)    NULL                    COMMENT '文号',
  issuer          VARCHAR(200)    NULL                    COMMENT '发布单位',
  publish_date    DATE            NULL                    COMMENT '成文日期',
  keywords        VARCHAR(500)    NULL                    COMMENT '关键词，逗号分隔，用于搜索',
  summary         TEXT            NULL                    COMMENT '摘要',
  current_file_id BIGINT UNSIGNED NULL                    COMMENT '当前有效文件ID，指向 document_file',
  status          TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1草稿 2已发布 3已下架 4已失效',
  publish_at      DATETIME(3)     NULL                    COMMENT '计划或实际发布时间',
  expire_at       DATETIME(3)     NULL                    COMMENT '失效时间，为空表示长期有效',
  allow_download  TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '是否允许下载：1允许 0仅预览',
  is_top          TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '是否置顶：1是 0否',
  read_count      INT UNSIGNED    NOT NULL DEFAULT 0       COMMENT '累计打开次数，统计用',
  created_by      BIGINT UNSIGNED NULL                    COMMENT '创建人',
  published_by    BIGINT UNSIGNED NULL                    COMMENT '发布人',
  created_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_category_status (category_id, status, publish_at),
  KEY idx_status_publish (status, publish_at),
  KEY idx_doc_no (doc_no),
  KEY idx_created_by (created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='公文';

DROP TABLE IF EXISTS document_file;
CREATE TABLE document_file (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  document_id   BIGINT UNSIGNED NOT NULL                COMMENT '公文ID',
  version       INT             NOT NULL DEFAULT 1       COMMENT '文件版本号',
  storage_key   VARCHAR(500)    NOT NULL                COMMENT '对象存储私有路径，禁止对外暴露',
  original_name VARCHAR(300)    NOT NULL                COMMENT '原始文件名',
  mime_type     VARCHAR(120)    NOT NULL                COMMENT '实际文件类型，上传时校验',
  file_size     BIGINT UNSIGNED NOT NULL                COMMENT '文件大小（字节）',
  checksum      CHAR(64)        NULL                    COMMENT '文件SHA-256',
  page_count    INT UNSIGNED    NULL                    COMMENT '页数，可解析时写入',
  is_current    TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '是否当前有效版本：1是 0否',
  uploaded_by   BIGINT UNSIGNED NULL                    COMMENT '上传人',
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_document_version (document_id, version),
  KEY idx_document_current (document_id, is_current)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='公文文件（DOC-03/09）';

DROP TABLE IF EXISTS document_grant;
CREATE TABLE document_grant (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  document_id      BIGINT UNSIGNED NOT NULL                COMMENT '公文ID',
  scope_type       TINYINT UNSIGNED NOT NULL                COMMENT '范围类型：1全体员工 2指定部门 3指定员工',
  target_id        BIGINT UNSIGNED NOT NULL DEFAULT 0       COMMENT '部门ID或员工ID，全员时为0',
  include_children TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '部门范围是否含下级：1含 0不含',
  created_at       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_document (document_id),
  KEY idx_target (scope_type, target_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='公文可见范围（DOC-04，列表/详情/搜索/预览统一鉴权依据）';

DROP TABLE IF EXISTS document_read_log;
CREATE TABLE document_read_log (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  document_id      BIGINT UNSIGNED NOT NULL                COMMENT '公文ID',
  document_file_id BIGINT UNSIGNED NULL                    COMMENT '打开的文件版本ID',
  employee_id      BIGINT UNSIGNED NOT NULL                COMMENT '员工ID',
  result           TINYINT UNSIGNED NOT NULL                COMMENT '打开结果：1成功 0失败',
  duration_seconds INT UNSIGNED    NULL                    COMMENT '停留时长（秒），可空',
  client_info      VARCHAR(200)    NULL                    COMMENT '客户端信息，用于排查预览失败',
  opened_at        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '打开时间',
  PRIMARY KEY (id),
  KEY idx_document_time (document_id, opened_at),
  KEY idx_employee_document (employee_id, document_id),
  KEY idx_result (result)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='公文阅读记录（DOC-11/12，去重阅读人数按 employee_id 统计）';

-- =====================================================================
-- 六、支撑与系统
-- =====================================================================

DROP TABLE IF EXISTS sms_verification;
CREATE TABLE sms_verification (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  phone         VARCHAR(20)     NOT NULL                COMMENT '接收手机号',
  code_hash     VARCHAR(64)     NOT NULL                COMMENT '验证码哈希，禁止存明文',
  scene         VARCHAR(32)     NOT NULL                COMMENT '使用场景：PHONE_CHANGE BIND',
  expires_at    DATETIME(3)     NOT NULL                COMMENT '过期时间',
  used_at       DATETIME(3)     NULL                    COMMENT '使用时间，非空即已失效',
  attempt_count TINYINT UNSIGNED NOT NULL DEFAULT 0      COMMENT '验证失败次数',
  ip            VARCHAR(45)     NULL                    COMMENT '请求IP',
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_phone_scene (phone, scene, created_at),
  KEY idx_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='短信验证码（AUTH-06）';

DROP TABLE IF EXISTS import_task;
CREATE TABLE import_task (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  task_type       TINYINT UNSIGNED NOT NULL                COMMENT '导入类型：1员工 2题目',
  file_name       VARCHAR(300)    NOT NULL                COMMENT '原始文件名',
  storage_key     VARCHAR(500)    NOT NULL                COMMENT '上传文件私有路径',
  status          TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1待处理 2校验中 3校验完成 4导入中 5成功 6部分失败 7失败',
  total_rows      INT UNSIGNED    NOT NULL DEFAULT 0       COMMENT '总行数',
  success_rows    INT UNSIGNED    NOT NULL DEFAULT 0       COMMENT '成功行数',
  failed_rows     INT UNSIGNED    NOT NULL DEFAULT 0       COMMENT '失败行数',
  error_file_key  VARCHAR(500)    NULL                    COMMENT '错误报告文件私有路径',
  error_summary   JSON            NULL                    COMMENT '错误摘要，如 {"row":12,"reason":"多选题答案不足两个"}',
  created_by      BIGINT UNSIGNED NOT NULL                COMMENT '发起人',
  started_at      DATETIME(3)     NULL                    COMMENT '开始处理时间',
  finished_at     DATETIME(3)     NULL                    COMMENT '处理完成时间',
  created_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_type_status (task_type, status, created_at),
  KEY idx_created_by (created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='批量导入任务（ORG-03、Q-04 预校验→确认导入→异步进度）';

DROP TABLE IF EXISTS export_task;
CREATE TABLE export_task (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  export_type   TINYINT UNSIGNED NOT NULL                COMMENT '导出类型：1考试成绩 2题目统计 3公文阅读明细 4员工名单',
  params        JSON            NULL                    COMMENT '导出筛选条件快照，保证结果可复现',
  status        TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '状态：1排队中 2生成中 3已完成 4失败 5已过期',
  file_key      VARCHAR(500)    NULL                    COMMENT '导出文件私有路径',
  row_count     INT UNSIGNED    NULL                    COMMENT '导出数据行数',
  fail_reason   VARCHAR(300)    NULL                    COMMENT '失败原因',
  requested_by  BIGINT UNSIGNED NOT NULL                COMMENT '发起人（管理员ID）',
  started_at    DATETIME(3)     NULL                    COMMENT '开始生成时间',
  finished_at   DATETIME(3)     NULL                    COMMENT '完成时间',
  expired_at    DATETIME(3)     NULL                    COMMENT '下载链接失效时间',
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_type_status (export_type, status, created_at),
  KEY idx_requested_by (requested_by, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='导出任务（EXAM-12、DOC-12，导出行为需写入 audit_log）';

DROP TABLE IF EXISTS admin_login_log;
CREATE TABLE admin_login_log (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  admin_user_id BIGINT UNSIGNED NULL                   COMMENT '管理员ID，账号不存在时为空',
  account      VARCHAR(64)     NOT NULL                COMMENT '登录账号',
  result       TINYINT UNSIGNED NOT NULL                COMMENT '结果：1成功 0失败',
  fail_reason  VARCHAR(100)    NULL                    COMMENT '失败原因',
  ip           VARCHAR(45)     NULL                    COMMENT '请求IP',
  user_agent   VARCHAR(300)    NULL                    COMMENT '客户端标识',
  created_at   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_account_time (account, created_at),
  KEY idx_result (result)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='管理员登录日志';

DROP TABLE IF EXISTS audit_log;
CREATE TABLE audit_log (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  operator_type TINYINT UNSIGNED NOT NULL                COMMENT '操作人类型：1管理员 2员工 3系统任务',
  operator_id   BIGINT UNSIGNED NOT NULL DEFAULT 0       COMMENT '操作人ID，系统任务为0',
  module        VARCHAR(32)     NOT NULL                COMMENT '模块：QUESTION EXAM GRADING DOCUMENT ORG SYSTEM',
  action        VARCHAR(64)     NOT NULL                COMMENT '动作：CREATE UPDATE DELETE PUBLISH UNPUBLISH GRADE REVISE GRANT EXPORT',
  target_type   VARCHAR(32)     NULL                    COMMENT '对象类型',
  target_id     BIGINT UNSIGNED NULL                    COMMENT '对象ID',
  before_data   JSON            NULL                    COMMENT '变更前关键字段快照',
  after_data    JSON            NULL                    COMMENT '变更后关键字段快照',
  result        TINYINT UNSIGNED NOT NULL DEFAULT 1      COMMENT '结果：1成功 0失败',
  request_id    VARCHAR(64)     NULL                    COMMENT '请求链路标识，便于与日志关联',
  ip            VARCHAR(45)     NULL                    COMMENT '请求IP',
  user_agent    VARCHAR(300)    NULL                    COMMENT '客户端标识',
  created_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_operator_time (operator_type, operator_id, created_at),
  KEY idx_target (target_type, target_id),
  KEY idx_module_action (module, action, created_at),
  KEY idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='操作审计日志（只追加，不提供业务修改入口）';

DROP TABLE IF EXISTS system_config;
CREATE TABLE system_config (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  config_key   VARCHAR(100)    NOT NULL                COMMENT '配置键',
  config_value VARCHAR(2000)   NOT NULL                COMMENT '配置值，复杂结构用JSON字符串',
  description  VARCHAR(300)    NULL                    COMMENT '配置说明',
  updated_by   BIGINT UNSIGNED NULL                    COMMENT '最后修改人',
  created_at   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_config_key (config_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='系统配置（含错题连对阈值、导入行数上限等可调策略）';

-- =====================================================================
-- 七、初始化基础数据
-- =====================================================================

INSERT INTO role (code, name, remark) VALUES
  ('SYSTEM_ADMIN', '系统管理员', '管理组织、员工、角色、系统参数和全部业务数据'),
  ('EXAM_ADMIN',   '考试管理员', '管理题库、试卷、考试、阅卷任务与成绩统计'),
  ('DOC_ADMIN',    '公文管理员', '管理公文分类、文件、发布范围与阅读统计'),
  ('GRADER',       '阅卷员',     '仅处理分配给自己的主观题阅卷任务')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO system_config (config_key, config_value, description) VALUES
  ('wrong_question.auto_remove_correct_times', '2', '错题连续答对多少次后自动移出错题本，0表示不自动移出'),
  ('import.max_sync_rows', '500', '同步导入的最大行数，超过则转为异步任务'),
  ('exam.default_pass_rate', '60', '默认及格分占总分的百分比'),
  ('document.max_file_size_mb', '100', '单个公文文件大小上限（MB）'),
  ('auth.sms.code_ttl_seconds', '300', '短信验证码有效期（秒）'),
  ('auth.sms.max_verify_attempts', '5', '短信验证码最大验证失败次数')
ON DUPLICATE KEY UPDATE description = VALUES(description);
