import { useEffect, useState, type ReactNode } from 'react';
import { Switch } from '@headlessui/react';
import {
  CircleCheck,
  Cpu,
  HardDrive,
  Info,
  LockKeyhole,
  Palette,
  Search,
  Shield,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { RuntimeInfo, SearchEngine, Settings } from '@/types';
import { useBrowser } from '@/store/browser';
import { useUI } from '@/store/ui';
import { DEFAULT_SETTINGS, SEARCH_ENGINES, getSearchEngine } from '@/lib/constants';
import { engine, inTauri } from '@/lib/engine';
import { isAndroidPlatform } from '@/lib/platform';
import { cn } from '@/lib/cn';

const GLOW_OPTIONS: { value: Settings['glow']; label: string; desc: string }[] = [
  { value: 'subtle', label: '克制', desc: '更深的黑，细节若隐若现' },
  { value: 'balanced', label: '平衡', desc: '默认的余烬光晕强度' },
  { value: 'vivid', label: '浓郁', desc: '更明亮的橙色调氛围' },
];

function EngineBadge({ engine: eng, size = 30 }: { engine: SearchEngine; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[10px] font-extrabold leading-none"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.42)),
        color: eng.color,
        background: eng.color + '1E',
        border: '1px solid ' + eng.color + '3D',
      }}
    >
      {eng.short}
    </span>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <Switch
      checked={checked}
      onChange={onChange}
      aria-label={label}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ember-500/50',
        checked ? 'border-ember-500/60 bg-ember-500/90' : 'border-white/[0.1] bg-white/[0.07]',
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 transform rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.45)] transition-transform duration-200',
          checked ? 'translate-x-[22px]' : 'translate-x-[3px]',
        )}
      />
    </Switch>
  );
}

function SectionCard({
  icon,
  title,
  eyebrow,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  eyebrow: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[22px] border border-white/[0.065] bg-white/[0.022] p-5 backdrop-blur-sm sm:p-6">
      <div className="mb-4 flex items-start gap-3.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ember-500/25 bg-ember-500/[0.1] text-ember-400">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="eyebrow !text-[9.5px] !text-dim">{eyebrow}</div>
          <h2 className="mt-1 text-[15.5px] font-bold tracking-[-0.005em] text-cream">{title}</h2>
          {description ? <p className="mt-1 text-[12px] leading-relaxed text-mist/70">{description}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2.5">
      <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dim">{label}</dt>
      <dd className={cn('break-all text-[12px] font-medium text-mist', mono && 'font-mono text-[11px]')}>{value}</dd>
    </div>
  );
}

export function SettingsView() {
  const settings = useBrowser((s) => s.settings);
  const updateSettings = useBrowser((s) => s.updateSettings);
  const historyCount = useBrowser((s) => s.history.length);
  const bookmarksCount = useBrowser((s) => s.bookmarks.length);
  const downloadsCount = useBrowser((s) => s.downloads.length);
  const closedCount = useBrowser((s) => s.closedTabs.length);
  const privateWsCount = useBrowser((s) => s.workspaces.filter((w) => w.private).length);
  const setClearDataOpen = useUI((s) => s.setClearDataOpen);
  const pushToast = useUI((s) => s.pushToast);

  const [runtime, setRuntime] = useState<RuntimeInfo | null>(null);
  const [runtimeChecked, setRuntimeChecked] = useState(false);

  useEffect(() => {
    let alive = true;
    void engine.runtimeInfo().then((info) => {
      if (!alive) return;
      setRuntime(info);
      setRuntimeChecked(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const currentEngine = getSearchEngine(settings.searchEngineId);

  const chooseEngine = (eng: SearchEngine) => {
    if (settings.searchEngineId === eng.id) return;
    updateSettings({ searchEngineId: eng.id });
    pushToast('默认搜索引擎已切换', 'info', eng.name);
  };

  const commitName = () => {
    const clean = settings.profileName.trim().slice(0, 24) || DEFAULT_SETTINGS.profileName;
    if (clean !== settings.profileName) updateSettings({ profileName: clean });
  };

  return (
    <div className="view-surface ember-scroll h-full w-full select-text overflow-y-auto">
      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-[960px] flex-col px-7 pb-10 pt-7 lg:px-10">
        <header className="animate-fade-up flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <div className="eyebrow">
              <span className="h-1.5 w-1.5 rounded-full bg-ember-500" />
              PREFERENCES
            </div>
            <h1 className="mt-2.5 text-[27px] font-extrabold leading-none tracking-[-0.025em] text-cream">设置</h1>
            <p className="mt-2.5 max-w-[560px] text-[12.5px] leading-relaxed text-mist/75">
              调整搜索引擎、外观与隐私偏好。所有更改都会自动保存在这台设备上。
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.025] px-3 py-1.5 text-[10.5px] font-medium text-dim">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
            自动保存 · 仅本机
          </div>
        </header>

        <div className="animate-fade-up delay-1 mt-7 flex flex-col gap-4">
          {/* Search engine */}
          <SectionCard
            icon={<Search size={17} strokeWidth={1.9} />}
            eyebrow="SEARCH"
            title="默认搜索引擎"
            description={'地址栏与起始页搜索将使用当前引擎；当前为 ' + currentEngine.name + '。'}
          >
            <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="默认搜索引擎">
              {SEARCH_ENGINES.map((eng) => {
                const active = settings.searchEngineId === eng.id;
                return (
                  <button
                    key={eng.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => chooseEngine(eng)}
                    className={cn(
                      'flex items-center gap-3 rounded-[15px] border px-3 py-2.5 text-left transition-all duration-150',
                      active
                        ? 'border-ember-500/50 bg-ember-500/[0.1] shadow-[0_12px_30px_-20px_rgba(255,107,26,0.8)]'
                        : 'border-white/[0.065] bg-white/[0.022] hover:border-white/[0.14] hover:bg-white/[0.04]',
                    )}
                  >
                    <EngineBadge engine={eng} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[12.5px] font-bold text-cream">{eng.name}</span>
                        {active ? <CircleCheck size={14} className="shrink-0 text-ember-400" /> : null}
                      </span>
                      <span className="mt-0.5 block truncate text-[10.5px] text-dim">{eng.note}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-dim">
              搜索请求会直接发送到所选引擎；Ember 不会代理或记录你的搜索内容。
            </p>
          </SectionCard>

          {/* Profile */}
          <SectionCard
            icon={<SlidersHorizontal size={17} strokeWidth={1.9} />}
            eyebrow="PROFILE"
            title="个人资料与时间"
            description="起始页会用你的名字问候，并按偏好显示时钟。"
          >
            <div className="grid gap-4 md:grid-cols-[1.1fr_1fr]">
              <div>
                <label htmlFor="ember-profile-name" className="mb-1.5 block text-[11px] font-semibold text-mist">
                  显示名称
                </label>
                <input
                  id="ember-profile-name"
                  value={settings.profileName}
                  onChange={(e) => updateSettings({ profileName: e.target.value.slice(0, 24) })}
                  onBlur={commitName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  maxLength={24}
                  placeholder="探索者"
                  spellCheck={false}
                  autoComplete="off"
                  className="input-dark !h-10 !text-[13px]"
                />
                <p className="mt-1.5 text-[10.5px] text-dim">最多 24 个字符；留空会恢复为「探索者」。</p>
              </div>
              <div className="flex flex-col justify-between gap-3 rounded-[15px] border border-white/[0.055] bg-white/[0.02] px-3.5 py-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-cream">24 小时制</div>
                    <div className="mt-0.5 text-[10.5px] leading-relaxed text-dim">关闭后起始页时钟显示 AM / PM。</div>
                  </div>
                  <Toggle checked={settings.clock24h} onChange={(v) => updateSettings({ clock24h: v })} label="24 小时制" />
                </div>
                <div className="rounded-[10px] border border-white/[0.05] bg-black/20 px-2.5 py-2 font-mono text-[11px] text-mist/75">
                  预览 · {settings.clock24h ? '21:08' : '09:08 PM'}
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Appearance */}
          <SectionCard
            icon={<Palette size={17} strokeWidth={1.9} />}
            eyebrow="APPEARANCE"
            title="外观与动效"
            description="Ember 使用黑橙视觉体系，这些选项会实时生效并保存在本机。"
          >
            <div>
              <div className="mb-2 text-[11px] font-semibold text-mist">光晕强度</div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="光晕强度">
                {GLOW_OPTIONS.map((opt) => {
                  const active = settings.glow === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => updateSettings({ glow: opt.value })}
                      className={cn(
                        'rounded-[15px] border px-3.5 py-3 text-left transition-all duration-150',
                        active
                          ? 'border-ember-500/50 bg-ember-500/[0.1] shadow-[0_12px_30px_-20px_rgba(255,107,26,0.8)]'
                          : 'border-white/[0.065] bg-white/[0.022] hover:border-white/[0.14] hover:bg-white/[0.04]',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className={cn('text-[12.5px] font-bold', active ? 'text-ember-200' : 'text-cream')}>{opt.label}</span>
                        {active ? <CircleCheck size={14} className="text-ember-400" /> : null}
                      </div>
                      <div className="mt-1 text-[10.5px] leading-relaxed text-dim">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-4 rounded-[15px] border border-white/[0.055] bg-white/[0.02] px-3.5 py-3">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-cream">胶片颗粒</div>
                  <div className="mt-0.5 text-[10.5px] leading-relaxed text-dim">在浏览器外框叠加一层细腻的噪点质感（不影响网页内容）。</div>
                </div>
                <Toggle checked={settings.grain} onChange={(v) => updateSettings({ grain: v })} label="胶片颗粒" />
              </div>
              <div className="flex items-center justify-between gap-4 rounded-[15px] border border-white/[0.055] bg-white/[0.02] px-3.5 py-3">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-cream">界面动效</div>
                  <div className="mt-0.5 text-[10.5px] leading-relaxed text-dim">启用过渡、淡入与光晕呼吸动画；关闭后界面即时切换。</div>
                </div>
                <Toggle checked={settings.motion} onChange={(v) => updateSettings({ motion: v })} label="界面动效" />
              </div>
            </div>
          </SectionCard>

          {/* Privacy */}
          <SectionCard
            icon={<Shield size={17} strokeWidth={1.9} />}
            eyebrow="PRIVACY"
            title="隐私与本地数据"
            description="Ember 没有账号体系与遥测，所有记录只写入本机应用数据（localStorage）。"
          >
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { label: '历史记录', value: historyCount },
                { label: '书签', value: bookmarksCount },
                { label: '下载记录', value: downloadsCount },
                { label: '可恢复标签页', value: closedCount },
              ].map((stat) => (
                <div key={stat.label} className="rounded-[14px] border border-white/[0.055] bg-white/[0.02] px-3 py-2.5">
                  <div className="font-mono text-[20px] font-medium leading-none tracking-[-0.02em] text-cream font-tabular">
                    {stat.value > 999 ? '999+' : stat.value}
                  </div>
                  <div className="mt-1.5 text-[10px] font-semibold text-dim">{stat.label}</div>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-[15px] border border-white/[0.055] bg-white/[0.02] px-3.5 py-3 text-[11.5px] leading-relaxed text-mist/75">
              <div className="flex items-start gap-2.5">
                <LockKeyhole size={14} className="mt-0.5 shrink-0 text-ember-400" />
                <div>
                  <span className="font-semibold text-cream">私密空间：</span>
                  目前有 {privateWsCount} 个私密工作区。私密空间只会阻止把访问写入本地历史记录，也不会保存已关闭标签页；它并不会隐藏网络请求、下载文件或系统级痕迹，也不等同于匿名网络。
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-[540px] text-[11px] leading-relaxed text-dim">
                清除本地记录会移除历史记录、下载记录与已关闭标签页恢复列表；不会移除书签、快捷方式、设置、当前打开的标签页，也不会删除磁盘上已下载的文件。
              </p>
              <button
                type="button"
                onClick={() => setClearDataOpen(true)}
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3.5 text-[12px] font-semibold text-rose-200 transition-colors hover:border-rose-500/45 hover:bg-rose-500/[0.13]"
              >
                <Trash2 size={13.5} />
                清除本地记录…
              </button>
            </div>
          </SectionCard>

          {/* About / runtime */}
          <SectionCard
            icon={<Info size={17} strokeWidth={1.9} />}
            eyebrow="ABOUT"
            title="关于 Ember"
            description={'一个用 Tauri 2 + React + Tailwind CSS 4 + Headless UI 构建的' + (isAndroidPlatform() ? ' Android 浏览器。' : '桌面浏览器。')}
          >
            <div className="mb-4 flex flex-wrap gap-1.5">
              {['Tauri 2', 'React 19', 'Vite 6', 'Tailwind CSS 4', 'Headless UI', 'Zustand'].map((tag) => (
                <span
                  key={tag}
                  className="inline-flex h-6 items-center rounded-lg border border-white/[0.07] bg-white/[0.03] px-2 font-mono text-[10px] font-medium text-mist/80"
                >
                  {tag}
                </span>
              ))}
            </div>

            {runtime ? (
              <dl className="grid gap-2.5 sm:grid-cols-2">
                <InfoRow label="应用版本" value={'Ember v' + runtime.appVersion} />
                <InfoRow
                  label="网页引擎"
                  value={runtime.engine + ' · ' + runtime.version + (runtime.webviewMulti ? ' · 多 WebView' : '')}
                />
                <InfoRow label="系统平台" value={runtime.platform + ' / ' + runtime.arch} />
                <InfoRow label="下载目录" value={runtime.downloadsDir} mono />
              </dl>
            ) : runtimeChecked ? (
              <div className="flex items-start gap-3 rounded-[15px] border border-white/[0.055] bg-white/[0.02] px-3.5 py-3 text-[11.5px] leading-relaxed text-mist/75">
                {inTauri() ? (
                  <>
                    <Cpu size={15} className="mt-0.5 shrink-0 text-dim" />
                    <span>
                      {isAndroidPlatform()
                        ? '未能读取 Android 运行时信息。请确认原生 WebView 桥接已启用。'
                        : '未能读取桌面运行时信息。请确认应用是通过 Tauri 桌面端启动的。'}
                    </span>
                  </>
                ) : (
                  <>
                    <HardDrive size={15} className="mt-0.5 shrink-0 text-ember-400" />
                    <span>
                      当前为<span className="font-semibold text-cream">浏览器预览 / 自动化测试模式</span>
                      ：网页通过内嵌 iframe 回退渲染；启动 Tauri 桌面端或 Android 原生端后会使用系统 WebView 作为原生子视图，并启用下载、页内查找与快捷键桥。
                    </span>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[12px] text-dim">
                <span className="ember-spinner" />
                正在读取运行时信息…
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
