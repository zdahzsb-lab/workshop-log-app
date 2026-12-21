import { Database, KeyRound, ShieldCheck, RefreshCw } from 'lucide-react'

export default function ConfigScreen({ onTrial }) {
  return (
    <div className="min-h-dvh bg-gradient-to-b from-brand-50 to-slate-100 px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <div className="text-center">
          <img src="/pwa-192x192.png" alt="" className="mx-auto h-16 w-16 rounded-2xl shadow-md" />
          <h1 className="mt-3 text-2xl font-extrabold text-slate-900">设备维护与工作日志</h1>
          <p className="mt-1.5 text-sm text-slate-500">应用已启动，但还没有找到环境变量，所以现在显示的是配置页面。</p>
        </div>

        <section className="card mt-5 p-4 text-center">
          <button className="btn-primary w-full" onClick={onTrial}>先试用本机版</button>
          <p className="mt-2 text-xs text-slate-500">不需要账号。试用数据只留在此浏览器，与正式账号隔离，不会自动上传。</p>
        </section>
        <div className="mt-6 space-y-4">
          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-bold text-slate-800"><KeyRound size={19} className="text-brand-700" /> 1. 新建 <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm">.env.local</code></h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">在项目文件夹里，把 <code className="rounded bg-slate-100 px-1 py-0.5">.env.example</code> 复制一份并改名为 <code className="rounded bg-slate-100 px-1 py-0.5">.env.local</code>，填入下面两项：</p>
            <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-900 p-3.5 text-xs leading-relaxed text-slate-100">{`VITE_SUPABASE_URL=https://你的项目编号.supabase.co
VITE_SUPABASE_ANON_KEY=你的 anon / publishable 公钥`}</pre>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">在 Supabase 后台：左下角 <b>Project Settings（项目设置）→ API</b>（新版叫 Data API）里复制 Project URL 和 anon public / publishable key。</p>
          </section>

          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-bold text-slate-800"><Database size={19} className="text-brand-700" /> 2. 运行建表脚本</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">进入 Supabase 左边栏的 <b>SQL Editor</b>，新建查询，把项目里的 <code className="rounded bg-slate-100 px-1 py-0.5">setup.sql</code> 全文粘贴进去，点 <b>Run</b>。它会创建数据表、开启 RLS、限制只能读写自己的数据，并加入实时同步。</p>
          </section>

          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-bold text-slate-800"><RefreshCw size={19} className="text-brand-700" /> 3. 重启本地预览</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">保存 <code className="rounded bg-slate-100 px-1 py-0.5">.env.local</code> 后，停止预览窗口（按 Ctrl + C），再运行：</p>
            <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-900 p-3.5 text-xs text-slate-100">npm run dev -- --host 0.0.0.0</pre>
            <p className="mt-2 text-xs text-slate-500">如果正在看构建后的预览（npm run preview），需要先运行 <code>npm run build</code> 再重启预览。刷新页面后这里就会变成邮箱密码登录页。</p>
          </section>

          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
            <h2 className="flex items-center gap-2 font-bold"><ShieldCheck size={19} /> 安全提醒</h2>
            <p className="mt-1.5"><b>绝对不要把 service_role 私钥填进这里。</b>前端只需要公开的 anon / publishable 公钥；真正的数据隔离由建表脚本里的 RLS 策略完成。完整图文步骤见项目附带的《使用说明》。</p>
          </section>
        </div>
      </div>
    </div>
  )
}
