# 设备维护与工作日志

一个给自己用的「个人设备维护 + 工作日志」网页应用，支持安装到 iPhone / 安卓主屏幕（PWA），电脑和手机通过 Supabase 实时双向同步。车间信号差时，新增和修改会先保存在手机浏览器的 IndexedDB 队列里，联网后自动补传。

> **给不写代码的你**：按下面顺序做就行。只需要完成一次 Supabase 配置，以后每天就是打开、登录、记日志。
> **安全底线**：前端只使用 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`（公开的 anon / publishable 公钥）。**绝对不要把 `service_role` 私钥或 `sb_secret_...` 填进任何文件或发到聊天里。** 数据隔离由数据库的 RLS 行级安全策略完成。

---

## 一、目录里有什么

| 路径 | 用途 |
| --- | --- |
| `setup.sql` | **完整建表 + RLS 安全策略脚本**，粘贴到 Supabase SQL Editor 运行 |
| `.env.example` | 环境变量模板（复制成 `.env.local` 再填写） |
| `src/` | 全部前端代码（React + Vite + Tailwind CSS） |
| `src/store.js` | IndexedDB 本地保存、待上传队列 outbox、拉取合并 |
| `src/utils.js` | 日期、搜索排序、日报、备忘解析、CSV / Excel / JSON 备份工具 |
| `public/` | PWA 图标、favicon |
| `vite.config.js` | Vite + PWA（manifest、Service Worker、离线缓存） |
| `tests/` | 自动化测试（离线队列、双设备同步、RLS 模拟、导出、解析等） |
| `dist/` | `npm run build` 生成的发布文件（可拖拽部署） |

**技术栈**：React 19、Vite 7、Tailwind CSS 4、Supabase（PostgreSQL + Auth）、IndexedDB（idb）、vite-plugin-pwa、SheetJS（Excel 导出）。

---

## 二、Supabase 配置（只做一次）

### 1. 创建项目

1. 打开 <https://supabase.com>，登录后点 **New project**。
2. 填项目名（例如 `workshop-log`）、数据库密码（自己记好）、地区选离你近的（例如 Singapore）。
3. 点 **Create new project**，等 1～2 分钟初始化完成。

### 2. 运行建表与 RLS 脚本

1. 在 Supabase 左侧栏点 **SQL Editor**（图标像终端 `>_`）。
2. 点 **New query**。
3. 用电脑记事本打开项目里的 `setup.sql`，**全选复制**，粘贴进 SQL Editor。
4. 点右下角 **Run**（或按 Ctrl + Enter）。
5. 下方出现 **Success** 就完成了。脚本可以重复运行，不会清空已有数据。

脚本会做这些事：

- 建 `work_logs`（所有日志记录）和 `work_options`（标签、故障码、项目号选项）两张表；
- 给两张表开启 **RLS 行级安全**；
- 收回 `anon`（未登录）权限，只给 `authenticated`（已登录）角色 `select / insert / update`；
- 策略规定 `user_id = auth.uid()`：只能读、写自己的数据；没有 `DELETE` 权限，删除采用 `deleted_at` 软删除；
- 自动写入 `updated_at` 服务器时间；
- 把两张表加入 `supabase_realtime` 发布，用于实时双向同步。

（可选）在 SQL Editor 运行下面两句，可以看到两张表都是 `rowsecurity = true`：

```sql
select tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename in ('work_logs','work_options');

select tablename, policyname, roles, cmd, qual, with_check from pg_policies
where schemaname = 'public';
```

### 3. 关闭公开注册，并创建唯一账号

1. 左侧栏进入 **Authentication** → **Sign In / Providers**（有些版本叫 **Providers**）→ 找到 **Email**。
2. 关闭 **Allow new users to sign up**（允许新用户注册）。保留 Email 登录开启。
3. 左侧栏进入 **Authentication** → **Users** → 点 **Add user** → **Create new user**。
4. 输入你的登录邮箱和密码；打开 **Auto Confirm User**（自动确认邮箱）。
5. 点 **Create user**。记住这个邮箱和密码，网页登录就用它。
6. 如果你看到的是旧界面：创建后在用户右侧菜单点 **Confirm email** / **Confirm user**，确认状态为已确认。

> 本应用登录页没有“注册”按钮，账号只能在这里由你手动创建。

### 4. 复制 API 地址和公开密钥

1. 左侧栏最下方点 **Project Settings**（齿轮图标）。
2. 打开 **Data API**（旧版叫 **API**），或点项目顶部的 **Connect**。
3. 复制 **Project URL**，类似 `https://abcdefghijkl.supabase.co`，不要带 `/rest/v1`。
4. 打开 **Project Settings → API Keys**，复制 **anon public**（旧版）或 **Publishable key**（新版的 `sb_publishable_...`）。
   - 这两个都是设计成可以放在浏览器里的公开信息，数据安全靠 RLS。
   - **不要复制 `service_role`、`secret key`、`sb_secret_...` 私钥！应用也会拒绝 `sb_secret_` 开头的密钥。**

---

## 三、配置 `.env.local`

**Windows 简便方法**：先在 <https://nodejs.org> 安装 Node.js 24 LTS（一路下一步）。右键 ZIP → 全部解压 → 进入 workshop-log 文件夹 → 双击 `start-windows.cmd`。它会复制模板并打开记事本。在两行等号后分别粘贴网址和公钥，按 Ctrl+S 保存、关闭记事本，回到黑色窗口按任意键。自动安装、构建并打开预览后，直接跳到下方“验证 1”。本脚本只需在你自己的电脑运行，下面是不用脚本的手动方法。

1. 在项目文件夹里，找到 `.env.example`，复制一份，把副本改名为 `.env.local`（注意：文件名开头有一个点，不能叫 `.env.local.txt`）。
2. 用记事本 / 文本编辑器打开 `.env.local`，改成两行（等号两边不要有空格，不要加引号）：

```env
VITE_SUPABASE_URL=https://你的项目编号.supabase.co
VITE_SUPABASE_ANON_KEY=你的 anon public 或 sb_publishable_ 开头的公钥
```

3. 保存文件。`.env.local` 已经写进 `.gitignore`，不会被提交到 Git。
4. **修改环境变量后必须重启开发服务器 / 重新构建**，正在运行的页面不会自动读取新值。

> 应用只读取这两个变量。如果没配置，会显示配置引导页，可点“先试用本机版”。试用数据与正式账号完全分开，不会自动上传；如有需要，切换前导出 JSON，正式登录后恢复。

---

## 四、本地启动与验证

推荐使用 Node.js 24 LTS。Windows 在解压后能看到 package.json 的文件夹地址栏输入 `cmd`，回车；Mac 右键项目文件夹 → 服务 → 新建位于文件夹位置的终端。分别输入下面两行，每行按一次回车：

```bash
npm install
npm run dev -- --host 0.0.0.0
```

终端会显示 `Local: http://localhost:5173/`，浏览器打开这个地址。手机和电脑在同一 Wi‑Fi 时也可以用电脑的局域网 IP 访问，但 **PWA 安装和离线启动需要 HTTPS**（见下一节部署）。

### 验证 1：登录与记住登录

1. 填写在 Supabase 后台创建的邮箱和密码，点 **登录**。
2. 登录失败时页面会用中文提示（邮箱或密码不正确、账号未验证等）。
3. 勾选 **记住登录**（默认已勾选），刷新页面或重新打开应直接进入首页。
4. 在 **设置 → 账号与同步 → 退出登录** 可以退出；退出不会删除本机还没上传的记录。

### 验证 2：7 条示例与实时同步

1. 进入底部（电脑端在顶部）**设置** → 找到“测试与示例数据” → 点 **导入 7 条测试示例数据**。
2. 等顶部状态标签变为 **已同步**。回到 **首页**，点击日期旁“今天”；可看到：
   - 红色边框的 **3-15-1 勿动** 自动排在最上面；
   - 3-24-3（通道 1-16，故障 06、0B）、2-16-3 等；
   - 今天共 3 条。点左箭头切到昨天，展开底部“已更换 / 已完成（1）”能看到 **2-36-4**。再点“今天”回去。搜索页不填条件可看全 7 条。
3. 点 **2-16-3** 设备编号，弹出设备履历：两条历史记录（当天一条、两天前一条），按日期倒序。
4. 用电脑和手机分别打开已部署的 HTTPS 网址（或同一浏览器的两个窗口），登录同一账号：
   - 在手机新增一条记录，点保存 → 顶部依次显示“同步中”→“已同步”；
   - 电脑端通常 1 秒左右自动出现；如果没有立刻出现，点顶部同步标签手动同步，或等待最多约 30 秒（应用还会在切回页面、网络恢复时自动同步）。
   - 反向在电脑修改 / 删除，手机端也会同步更新。

### 验证 3：离线保存与补传

1. 离线重开请使用 HTTPS 部署版或本机 `npm run build` 后的 `npm run preview`，开发模式不缓存应用外壳。联网登录后等顶部显示“已同步”，再刷新一次。
2. 在手机新增或修改一条记录，然后保持页面打开，打开飞行模式（或关闭 Wi‑Fi 与流量）。
3. 新增 / 修改一条记录并保存：顶部标签会变成 **离线待同步**，右下角有数字；记录立即出现在列表里。
4. 恢复网络：应用自动显示“同步中”→“已同步”，云端和另一台设备出现这条记录。整个过程不用手动重录。

> 顶部状态小标签的含义：**已同步** / **同步中** / **离线待同步** / **同步失败**。点它可手动立即同步。离线时点击会提示暂无网络。同步失败会在设置页显示中文原因（如未运行 `setup.sql`、登录失效等）。

### 验证 4：其他功能

- **批量导入**：首页 →“批量导入”→ 粘贴以设备号开头的多行文字 →“解析并预览”→ 核对/修改/选定日期 →“确认导入”。不以设备号开头的后续行会拼到上一条备注；最开头没有归属的行会黄框提示。
- **全局搜索**：底部“搜索”，可按设备号、项目号、通道号、故障码、状态、日期范围和关键词组合筛选；点设备号看履历。
- **日报**：首页 →“生成日报”→ 选单日或日期范围 → 复制日报 / 下载 TXT。
- **导出备份**：设置 →“导出 CSV”“导出 Excel（.xlsx）”“导出 JSON”；“从 JSON 恢复”选择之前的 JSON 文件即可（会确认后按 id 覆盖同 id 记录，不会删除备份之外的数据）。
- **标签管理**：设置 → 快捷选项管理，可新增 / 删除现象标签、故障码、项目号，删除和新增都会同步到其他设备。已有记录里的标签不受删除影响。
- **清空示例**：设置 →“清空示例数据”，只软删除 `is_sample` 的示例记录，你自己创建的记录不受影响。

---

## 五、部署到 HTTPS 并安装到 iPhone 主屏幕

PWA 的 Service Worker 和“添加到主屏幕”需要 **HTTPS**（本机 `localhost` 调试除外）。

### 方式 A：拖拽发布（最快试一次）

1. 电脑本地已填好 `.env.local` 并执行 `npm run build`，生成 `dist` 文件夹。
2. 打开 <https://app.netlify.com/drop>（Netlify Drop）或 Cloudflare Pages 的 Direct Upload，把整个 `dist` 文件夹拖进去。
3. 等上传完成，得到一个 `https://xxx.netlify.app` 地址。以后改了代码或环境变量，需要重新 `npm run build` 并再次拖拽 `dist`。

### 方式 B：GitHub + Vercel（长期使用，推荐）

1. 把项目上传到自己 GitHub 的私有仓库（**不要**把 `.env.local` 上传；`.gitignore` 已忽略它）。
2. 打开 <https://vercel.com>，用 GitHub 登录，点 **Add New → Project**，选择这个仓库。
3. 在 **Environment Variables** 添加两条（只加这两个）：
   - `VITE_SUPABASE_URL` = 你的 Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = 你的 anon / publishable 公钥
4. Framework Preset 选 Vite（一般会自动识别）；Build Command 填 `npm run build`；Output Directory 填 `dist`。
5. 点 **Deploy**，完成后得到 `https://xxx.vercel.app`。
6. 以后 `git push` 就会自动重新发布。

### iPhone 添加到主屏幕

1. 用 iPhone 自带 **Safari** 打开你的 HTTPS 地址（不要在微信里打开）。
2. 点底部中间的 **分享** 按钮（方框带向上箭头）。
3. 向上滑菜单，点 **添加到主屏幕**。
4. 确认名称为“设备日志”，点右上角 **添加**。
5. 以后从主屏幕的“设备日志”图标打开，就是全屏应用；已勾选“记住登录”时不需要每次输入密码。

安卓 Chrome / 电脑 Chrome 可在浏览器菜单里选 **安装应用** 或 **添加到主屏幕**。

> 首次打开需要联网加载一次，Service Worker 才会缓存应用外壳；之后断网也能打开看记录、新增和修改。**记得定期在设置里导出 JSON 备份**。

---

## 六、同步机制与使用注意

- **本地优先**：新增、修改、删除、批量导入、恢复备份、标签增删，都是先写进当前账号的 IndexedDB（本机缓存 + outbox 队列），再尝试上传。
- **上传**：`outbox` 每条记录保存最后一次修改的快照，每批最多 100 条。上传成功且期间未被再次修改，才会从队列移除。网络失败 / 权限错误时队列保留，顶部显示“同步失败”或“离线待同步”。应用关闭后不能保证后台上传，请联网后打开应用等到显示已同步，再清理浏览器数据。
- **拉取**：从云端按 `updated_at` 增量读取自己的数据；本机还有未上传修改的同一条记录时，**不会被远端覆盖**。
- **多设备冲突**：如果两台设备离线时改了同一条记录，后上传成功的那一版生效（整条记录最后写入胜出），不会做字段级合并。
- **实时**：登录后订阅 Supabase Realtime 的 `work_logs` / `work_options` 变更；此外每 30 秒、切回页面、窗口聚焦、网络恢复、点击顶部同步标签时都会补同步。即使 Realtime 网络被限制，数据也不会因此丢失。
- **软删除**：删除记录只是在 `deleted_at` 写入时间，其他设备同步后隐藏；JSON 完整备份会保留这些删除标记，CSV/Excel/日报不包含已删除记录。
- **退出登录**：本机数据按账号 UUID 分开存放在 IndexedDB（`workshop-log:<user-id>`），其他账号登录看不到。退出不会自动清空本机缓存和待上传队列；换账号不会看到上一个账号的数据。
- **离线时**：第一次登录或登录失效后需要联网；已记住登录且应用外壳已缓存时，可离线打开、查看、新增、修改。离线数据存在浏览器 IndexedDB，明文存储，请给手机设置锁屏密码；公共电脑使用后建议退出并清理浏览器站点数据（先确认已同步）。

---

## 七、常见问题

| 现象 | 原因与处理 |
| --- | --- |
| 打开后只看到“先试用本机版” | 没找到有效的 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`。检查文件是否叫 `.env.local`、是否在项目根目录、有没有多余空格或引号；保存后重启 `npm run dev`。`npm run preview` 需要先重新 `npm run build`。 |
| 登录提示“邮箱或密码不正确” | 核对 Supabase → Authentication → Users 里的邮箱和密码；用 Add user 创建后要 Auto Confirm；不要用数据库密码登录。 |
| 登录提示“邮箱尚未验证” | Supabase → Authentication → Users → 找到该用户 → 确认邮箱 / Confirm user。 |
| 同步失败提示“云端还没有数据表” | 还没在 SQL Editor 运行 `setup.sql`，或运行失败。重新打开 SQL Editor 粘贴全文 Run。 |
| 同步失败提示“云端拒绝访问 / RLS” | 确认运行的是本文的完整脚本；确认关闭公开注册不影响已登录账号；不要使用 secret key。 |
| 顶部显示“同步失败” | 点顶部标签看提示；检查网络、Supabase 项目是否被暂停（免费项目长期不活跃会暂停，去后台 Restore）、登录是否失效（退出重登）。本机数据仍在，修好后点同步即可补传。 |
| 另一台设备要等一会儿才更新 | Realtime 可能被网络限制；点顶部同步标签可立即拉取，否则最多约 30 秒或切回页面时同步。确认 `setup.sql` 已把两张表加入 `supabase_realtime`。 |
| iPhone 添加到主屏幕后打不开 / 没离线 | 必须 HTTPS，且用 Safari 打开并添加到主屏幕；首次打开需联网完成缓存；不要在无痕模式测试。 |
| 下载报表 / 备份没有反应（iPhone PWA） | iOS 对下载支持因版本不同；同样内容可以先“复制日报”粘贴到备忘录，或在电脑 Safari / Chrome 导出 JSON/CSV。 |
| 想重新导入 7 条示例 | 先到设置点“清空示例数据”，同步后再点“导入 7 条测试示例数据”。 |
| 标签删错了 | 在设置里重新输入同名标签点“添加”即可恢复；历史记录里的标签从未被改动。 |

---

## 八、安全设计说明

- 前端环境变量只有 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY`，且代码会拒绝 `sb_secret_` 开头的值；仓库中没有也不应出现 `service_role` 私钥。
- `setup.sql` 对 `work_logs`、`work_options` 都启用 RLS，收回 `public/anon` 权限，只允许 `authenticated` 对 `user_id = auth.uid()` 的行执行 `select/insert/update`，并取消 `DELETE` 授权，改用 `deleted_at` 软删除。
- 同步上传时每条数据都带当前登录用户 `user_id`，数据库策略会再次校验，不能通过改请求读写别人数据。
- PWA 离线缓存只缓存应用静态文件（JS/CSS/HTML/图标）；业务数据存在 IndexedDB。
- CSV 导出对以 `= + - @` 开头的单元格加单引号，Excel 导出按文本字符串写入，避免被当成公式执行。
- 导入解析、JSON 恢复都有结构和字段校验；恢复只使用备份里的业务字段，`user_id` 强制绑定为当前登录账号。

---

## 九、开发与测试命令

```bash
npm install          # 安装依赖
npm run dev -- --host 0.0.0.0   # 本地开发，默认 5173 端口
npm run build        # 生成 dist（含 Service Worker 与 manifest）
npm run preview -- --host 0.0.0.0  # 预览构建产物，默认 4173 端口
npm test             # 18 项自动化测试（离线队列、修改冲突、软删除、选项同步、分页、解析、导出等）
```

已验证内容见项目交付说明。

---

## 附：建表 SQL（与 `setup.sql` 内容一致）

```sql
-- 设备维护与工作日志 · Supabase 建表与安全策略
-- 用法：Supabase 后台 → SQL Editor → New query → 整段粘贴 → Run。
-- 可重复运行（不会清空已有数据）。
-- 安全模型：两张表都开启 RLS；仅 authenticated 角色可读写，且 user_id 必须等于 auth.uid()。
-- 删除采用 deleted_at 软删除，所以不授予 DELETE 权限。
-- 请勿在任何前端代码或环境变量里使用 service_role / secret 私钥。
begin;
create table if not exists public.work_logs (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 id uuid not null default gen_random_uuid(),
 log_date date not null default current_date,
 equipment_code text not null check (length(trim(equipment_code)) > 0),
 project_code text not null default '', channel text not null default '',
 fault_codes text[] not null default '{}', tags text[] not null default '{}',
 description text not null default '',
 status text not null default 'pending' check(status in ('pending','observing','quoted','do_not_touch','done')),
 is_sample boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 deleted_at timestamptz, primary key(user_id,id)
);
create index if not exists work_logs_date on public.work_logs(user_id,log_date desc);
create index if not exists work_logs_updated on public.work_logs(user_id,updated_at);
create index if not exists work_logs_equipment on public.work_logs(user_id,equipment_code);
create table if not exists public.work_options (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('tags','fault_codes','project_code')),
 name text not null check(length(trim(name))>0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 deleted_at timestamptz, primary key(user_id,kind,name)
);
create index if not exists work_options_updated on public.work_options(user_id,updated_at);

create or replace function public.work_stamp() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then new.created_at:=old.created_at; end if;
 new.updated_at:=clock_timestamp(); return new;
end; $$;
do $$
declare t text;
begin
 foreach t in array array['work_logs','work_options'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update on public.%I to authenticated',t);
  execute format('drop policy if exists own_rows on public.%I',t);
  execute format('create policy own_rows on public.%I for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id)',t);
  execute format('drop trigger if exists stamp on public.%I',t);
  execute format('create trigger stamp before insert or update on public.%I for each row execute function public.work_stamp()',t);
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
   execute format('alter publication supabase_realtime add table public.%I',t);
  end if;
 end loop;
end; $$;
commit;
```
