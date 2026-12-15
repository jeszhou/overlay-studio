import type { OverlayFileState } from "../hooks/useOverlayFile";
import { uploadErrText } from "../uploadErr";
import { VERSION_LABEL, VERSION_TITLE } from "../version";
import { PROMO_URL } from "../promo";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ACCENT_OPTIONS } from "../effects/hud/accent";
import { CUSTOM_FONTS } from "../fonts";

export type StudioTab = "edit" | "library";

// 外壳外观 = 两根正交的轴,可任意组合:
//   风格(form)  = 形状骨架,规则在 App.css 的「风格骨架」一节
//   配色(palette) = 颜色取值表,在 index.css
// 都用 "" 表示默认,和之前的皮肤 id 一个套路。
// mate = 这个风格的「原配」配色:换风格时会自动带上,除非你已经自己挑过配色
export const FORMS = [
  { id: "", name: "编辑部", hint: "直角 · 细线分区 · 按钮组熔接", mate: "" },
  { id: "ios", name: "iOS", hint: "圆角填充 · 分段控件 · 胶囊开关", mate: "blue-light" },
  // 名字点明继承关系:玻璃不是第三种骨架,是 iOS 控件语言 + 药丸圆角 + 毛玻璃材质
  { id: "glass", name: "iOS·玻璃", hint: "iOS 骨架 + 药丸圆角 + 毛玻璃 + 墙纸随配色", mate: "frost" },
  { id: "float", name: "浮岛", hint: "面板被间隙隔开 · 18px 大圆角 · iOS 控件语言", mate: "void" },
  { id: "brutal", name: "粗野主义", hint: "3px 粗边 · 硬投影 · 按下位移", mate: "light" },
  { id: "tui", name: "终端 TUI", hint: "等宽字 · 方括号按钮 · 全直角", mate: "hud" },
  { id: "material", name: "Material(谷歌)", hint: "M3 · 全圆角按钮 · 色调容器 · 控件大一档", mate: "md-violet" },
  { id: "quiet", name: "无界极简", hint: "无边框无填充 · 只靠间距和字重", mate: "forest" },
];

export const PALETTES = [
  { id: "", name: "瑞士·暗" },
  { id: "light", name: "瑞士·亮" },
  { id: "clay", name: "象牙陶土" },
  { id: "hud", name: "终端荧光" },
  { id: "pro", name: "经典灰蓝" },
  { id: "sketch", name: "线框手账" },
  { id: "frost", name: "冷灰白" },
  { id: "desert", name: "荒漠" },
  { id: "forest", name: "雾林" },
  { id: "blue-light", name: "系统蓝·浅" },
  { id: "blue-dark", name: "系统蓝·暗" },
  { id: "void", name: "深空紫" },
  { id: "md-violet", name: "Material 紫" },
];

/* 旧的单轴皮肤 id → 两轴取值。localStorage 里存的是老值时迁移一次。
   ios-glass 拆开后就是「玻璃 + 系统蓝·浅」,不再需要单独一套。 */
export const LEGACY_SKIN_MAP: Record<string, { form: string; palette: string }> = {
  "": { form: "", palette: "" },
  "swiss-light": { form: "", palette: "light" },
  clay: { form: "", palette: "clay" },
  hud: { form: "", palette: "hud" },
  pro: { form: "", palette: "pro" },
  sketchbook: { form: "", palette: "sketch" },
  karelia: { form: "", palette: "forest" },
  glass: { form: "glass", palette: "frost" },
  p58: { form: "glass", palette: "desert" },
  ios: { form: "ios", palette: "blue-light" },
  "ios-dark": { form: "ios", palette: "blue-dark" },
  "ios-glass": { form: "glass", palette: "blue-light" },
};

interface TopBarProps {
  tab: StudioTab;
  onTab: (t: StudioTab) => void;
  /* 编辑台 */
  curT: number;
  duration: number;
  playing: boolean;
  selectedCardNumber: number;
  total: number;
  handoff: OverlayFileState;
  onFinish: () => void;
  onImportSrt: (file: File | null) => void;
  hasSrt: boolean;
  globalTheme: "light" | "dark";
  fxScale: number;
  videoScale: number;
  onVideoScale: (v: number) => void;
  animSpeed: number;
  onAnimSpeed: (v: number) => void;
  onGlobalTheme: (theme: "dark" | "light") => void;
  /** 全局口播视频(H264):运镜卡导出共用,传一次即可 */
  cam: string;
  onSetCam: (src: string) => void;
  onFxScale: (v: number) => void;
  muted: boolean;
  onToggleMute: () => void;
  onPlayPause: () => void;
  onReset: () => void;
  saveStatus: string;
  ratio: "h" | "v" | "4:3";
  onRatio:(ratio:"h" | "v" | "4:3")=>void;
  onImportJson: (file: File | null) => void;
  onLoadDemo: () => void;
  /* 效果库 */
  effectName: string;
  onReplay: () => void;
  /* 通用 */
  exporting: boolean;
  hasVideo: boolean;
  /** 视频正在落盘:按钮要变灰。传一条几百 MB 的口播要几十秒,
      不变灰的话界面像是没反应,人会再点一次 —— 那一次点击正是后台崩溃的触发点 */
  videoBusy: boolean;
  onVideo: (file: File | null) => void;
  onExport: () => void;
  /* 外壳外观:风格(形状) × 配色(颜色),两根轴各自独立 */
  form: string;
  onForm: (id: string) => void;
  palette: string;
  onPalette: (id: string) => void;
  /* 偏好设置(齿轮面板) */
  hasDoc: boolean;
  font: string;
  onFont: (f: string) => void;
  glow: boolean;
  onToggleGlow: () => void;
  breath: boolean;
  onToggleBreath: () => void;
  inkColor: string;
  onInkColor: (c: string) => void;
  onUnifyAccent: (accent: string) => void;
  showGuides: boolean;
  onToggleGuides: () => void;
  showPerson: boolean;
  onTogglePerson: () => void;
}

function usePopover(width: number) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 52, left: 12 });
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const place = useCallback(() => {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const top = Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 210));
    setPos({ top, left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) });
  }, [width]);
  useLayoutEffect(() => {
    if (!open) return;
    const target = panel.current?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?? panel.current?.querySelector<HTMLElement>('button:enabled');
    target?.focus({ preventScroll: true });
    place();
    const observer = new ResizeObserver(place);
    if (button.current) observer.observe(button.current.closest(".topbar") ?? button.current);
    const away = (e: Event) => {
      const t = e.target as Node;
      if (!root.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    const navigate = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
        return;
      }
      if (!panel.current || !panel.current.contains(e.target as Node)) return;
      const menu = panel.current.getAttribute("role") === "menu";
      const keys = menu ? ["ArrowUp", "ArrowDown"] : ["ArrowLeft", "ArrowRight"];
      const items = Array.from(panel.current.querySelectorAll<HTMLButtonElement>(
        menu ? '[role="menuitem"]:enabled' : '[role="tab"]',
      ));
      const index = items.findIndex(item => item === e.target);
      if (index < 0 || !keys.includes(e.key)) return;
      e.preventDefault();
      const next = items[(index + (e.key === keys[0] ? -1 : 1) + items.length) % items.length];
      next.focus();
      if (!menu) next.click();
    };
    const bar = root.current?.closest(".tb-group");
    bar?.addEventListener("scroll", place);
    bar?.parentElement?.addEventListener("scroll", place);
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", navigate);
    return () => {
      observer.disconnect();
      bar?.removeEventListener("scroll", place);
      bar?.parentElement?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
      document.removeEventListener("keydown", navigate);
    };
  }, [open, place]);
  return { open, setOpen, root, panel, button, pos, toggle: () => { place(); setOpen(v => !v); } };
}

/* 顶栏放不下时,读数按「整格」藏,不能切半个字。
   ——切一半会正好切在按钮组左边缘,看起来像按钮压住了数字。
   格子自己不参与压缩(nowrap + 自然宽度),所以量到的位置和裁没裁无关,
   直接比右边缘就知道谁露在外面;用 visibility 藏是为了留住布局,
   下次量还是同一份坐标,不会藏一格→变宽→又该显示→抖起来。
   窗口变窄时先隐藏次要读数。 */
function useMeterFit() {
  const meterRef = useRef<HTMLDivElement>(null);
  // 不给依赖数组:每次重渲染都重量一遍(格子会随卡片/选中动态增减)
  useEffect(() => {
    const m = meterRef.current;
    if (!m) return;
    const fit = () => {
      const edge = m.getBoundingClientRect().right;
      for (const cell of Array.from(m.children) as HTMLElement[]) {
        cell.style.visibility = cell.getBoundingClientRect().right <= edge + 0.5 ? "" : "hidden";
      }
    };
    fit();
    // 换风格时父组件的 effect 才刚把 data-form 写到 <html> 上,而子组件的 effect
    // 比父组件先跑 —— 这一帧量到的还是旧样式,下一帧补量一次才是新控件尺寸
    const raf = requestAnimationFrame(fit);
    const ro = new ResizeObserver(fit);
    ro.observe(m);
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  });
  return meterRef;
}

function fmt(t: number) {
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

export function TopBar({
  tab,
  onTab,
  curT,
  duration,
  playing,
  total, selectedCardNumber, handoff, onFinish, hasSrt, onImportSrt,
  globalTheme, onGlobalTheme, cam, onSetCam,
  fxScale, onFxScale, videoScale, onVideoScale, animSpeed, onAnimSpeed,
  muted,
  onToggleMute,
  onPlayPause,
  onReset,
  saveStatus, ratio, onRatio, onImportJson,
  onLoadDemo,
  effectName,
  onReplay,
  exporting,
  hasVideo,
  videoBusy,
  onVideo,
  onExport,
  form,
  onForm,
  palette,
  onPalette,
  hasDoc,
  font,
  onFont,
  glow,
  onToggleGlow,
  breath,
  onToggleBreath,
  inkColor,
  onInkColor,
  onUnifyAccent,
  showGuides,
  onToggleGuides,
  showPerson,
  onTogglePerson,
}: TopBarProps) {
  const { open: prefsOpen, root: prefsRef, panel: popRef, button: btnRef, toggle: openPrefs, pos } = usePopover(340);
  const { open: importOpen, setOpen: setImportOpen, root: importRef, panel: importPopRef,
    button: importBtnRef, toggle: openImport, pos: importPos } = usePopover(288);
  const [prefsSection, setPrefsSection] = useState<"output" | "workspace">("output");
  const { busy, note, synced, aiReady, sync, pull } = handoff;
  const canSync = hasDoc || hasSrt;
  const srtRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const [camUploading, setCamUploading] = useState(false);
  // 全局口播上传:存进项目 public/demo,导出的无头浏览器才读得到
  const pickCam = async (file: File | null) => {
    if (!file || camUploading) return;
    setCamUploading(true);
    try {
      const res = await fetch(`/api/upload-demo?name=${encodeURIComponent(file.name)}`, {
        method: "POST",
        body: file,
      });
      const data = await res.json();
      if (data.ok) onSetCam(data.src);
      else alert(`❌ 上传失败:${data.error}`);
    } catch (e) {
      alert(`❌ 上传失败:${uploadErrText(e)}`);
    } finally {
      setCamUploading(false);
    }
  };
  const meterRef = useMeterFit();
  // 当前风格的原配配色 —— 只用来在下拉里打个「原配」标记,换不换由 App 决定
  const mate = FORMS.find((f) => f.id === form)?.mate ?? "";
  const videoRef = useRef<HTMLInputElement>(null);
  const jsonRef = useRef<HTMLInputElement>(null);
  const runImport = (action: () => void) => {
    setImportOpen(false);
    importBtnRef.current?.focus();
    action();
  };
  return (
    <div className="topbar">
      <div className="tb-brand">
        <div className="tb-brand-row">
          OVERLAY<em>/</em>STUDIO
          <span className="tb-ver" title={VERSION_TITLE}>{VERSION_LABEL} 免费版<span className="tb-source"> · 源码公开</span></span>
        </div>
        <span className={`tb-save ${saveStatus.includes("失败") ? "is-error" : ""}`} role="status" title={saveStatus}>{saveStatus}</span>
      </div>

      {/* 模式切换:一眼看清自己在哪 */}
      <button className={`tb-tab ${tab === "edit" ? "is-on" : ""}`} onClick={() => onTab("edit")}>
        编辑台
      </button>
      <button
        className={`tb-tab ${tab === "library" ? "is-on" : ""}`}
        onClick={() => onTab("library")}
      >
        效果库
      </button>
      {PROMO_URL ? (
        <a
          className="tb-pro"
          href={PROMO_URL}
          target="_blank"
          rel="noreferrer"
          aria-label="升级 Pro（在新标签页打开官网购买页）"
          title="在新标签页打开 Overlay Studio Pro 官网购买页"
        >
          升级 Pro ↗
        </a>
      ) : null}

      {/* 读数模块 */}
      <div className="tb-meter" ref={meterRef}>
        {tab === "edit" ? (
          <>
            <div className="tb-cell tb-cell--time">
              <span className="tb-k">时间</span>
              <span className="tb-v">
                {fmt(curT)} <i>/ {fmt(duration)}</i>
              </span>
            </div>
            {total > 0 && (
              <div className="tb-cell">
                <span className="tb-k">卡片</span>
                <span className="tb-v">
                  {selectedCardNumber > 0 ? selectedCardNumber : "—"}<i>/{total}</i>
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="tb-cell">
            <span className="tb-k">Effect</span>
            <span className="tb-v tb-v--acc">{effectName}</span>
          </div>
        )}
      </div>

      <span className="tb-flex" />

      {/* 熔接按钮组 */}
      <div className="tb-group">
        <div className="tb-prefs" ref={prefsRef}>
          <button
            ref={btnRef}
            className={`tb-gear ${prefsOpen ? "is-on" : ""}`}
            onClick={openPrefs}
            title="偏好设置(全局)"
            aria-expanded={prefsOpen}
            aria-haspopup="dialog"
          >
            ⚙ 全局设置
          </button>
          {/* 挂到 body 上,不能留在顶栏里:「玻璃」风格给 .topbar 加了 backdrop-filter,
              带 filter 的元素会变成后代 fixed 的包含块 —— 面板于是相对顶栏定位、
              又被顶栏的 overflow:hidden 裁成一道白边,看起来就是「设置拉不下来」。 */}
          {prefsOpen &&
            createPortal(
              <div className="tb-prefs-pop" role="dialog" aria-label="全局设置" ref={popRef} style={{ ...pos, maxHeight: `calc(100dvh - ${pos.top + 12}px)` }}>
              <div className="tb-prefs-tabs" role="tablist" aria-label="全局设置范围">
                <button role="tab" tabIndex={prefsSection === "output" ? 0 : -1} aria-selected={prefsSection === "output"} className={prefsSection === "output" ? "is-on" : ""} onClick={() => setPrefsSection("output")}>影响成片</button>
                <button role="tab" tabIndex={prefsSection === "workspace" ? 0 : -1} aria-selected={prefsSection === "workspace"} className={prefsSection === "workspace" ? "is-on" : ""} onClick={() => setPrefsSection("workspace")}>仅编辑台</button>
              </div>
              {prefsSection === "output" ? <>
              <div className="tb-prefs-scope">这些设置会保存到编排，并影响导出的画面。</div>

              <div className="tb-prefs-row tb-prefs-row--col">
                <span>全局主色</span>
                <div className="tb-swatches">
                  {ACCENT_OPTIONS.map((a) => (
                    <button
                      key={a.value}
                      className={`tb-sw acc-${a.value}`}
                      title={`把所有卡的强调色统一成「${a.label}」`}
                      onClick={() => onUnifyAccent(a.value)}
                      disabled={!hasDoc}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
                <div className="tb-prefs-hint">
                  {hasDoc ? "点一下改写所有卡的强调色,可撤销" : "先加卡片或导入编排"}
                </div>
              </div>

              <div className="tb-prefs-row">
                <span>全局文字色</span>
                <span className="tb-prefs-ctl">
                  <input
                    aria-label="全局文字色" type="color"
                    value={inkColor || "#ffffff"}
                    onChange={(e) => onInkColor(e.target.value)}
                    disabled={!hasDoc}
                  />
                  <button className="tb-mini" onClick={() => onInkColor("")} disabled={!hasDoc || !inkColor}>
                    恢复默认
                  </button>
                </span>
              </div>

              <div className="tb-prefs-row">
                <span>全局字体</span>
                <select
                  className="tb-prefs-ctl"
                  aria-label="全局字体" value={font}
                  onChange={(e) => onFont(e.target.value)}
                  disabled={!hasDoc}
                >
                  <option value="">默认(IBM Plex Sans SC)</option>
                  {CUSTOM_FONTS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>

              <div className="tb-prefs-row">
                <span>文字光晕(发虚就关)</span>
                <button
                  className={`switch ${glow ? "is-on" : ""}`}
                  role="switch"
                  aria-label="文字光晕" aria-checked={glow}
                  onClick={onToggleGlow}
                  disabled={!hasDoc}
                >
                  <span className="switch-knob" />
                </button>
              </div>

              <label className="tb-prefs-row">
                <span>画幅</span>
                <select className="tb-prefs-ctl" aria-label="画幅" value={ratio}
                  onChange={e => onRatio(e.target.value as typeof ratio)}>
                  <option value="h">横版 16:9</option>
                  <option value="4:3">横版 4:3</option>
                  <option value="v">竖版 9:16</option>
                </select>
              </label>
              <div className="tb-prefs-row">
                <span>呼吸感(卡片落定后微动)</span>
                <button
                  className={`switch ${breath ? "is-on" : ""}`}
                  role="switch"
                  aria-label="呼吸感" aria-checked={breath}
                  onClick={onToggleBreath}
                  disabled={!hasDoc}
                >
                  <span className="switch-knob" />
                </button>
              </div>

              <div className="tb-prefs-row tb-prefs-row--col">
                <span>全局底色（所有卡片）</span>
                <div className="seg">
                  <button className={`seg-btn ${globalTheme === "dark" ? "is-on" : ""}`} onClick={() => onGlobalTheme("dark")} disabled={!hasDoc}>🌙 暗底</button>
                  <button className={`seg-btn ${globalTheme === "light" ? "is-on" : ""}`} onClick={() => onGlobalTheme("light")} disabled={!hasDoc}>🌞 亮底</button>
                </div>
              </div>

              <label className="tb-prefs-row tb-prefs-row--col">
                <span>特效整体大小 <b>{Math.round(fxScale * 100)}%</b></span>
                <input className="tb-prefs-range" type="range" min={0.5} max={1.6} step={0.05} value={fxScale} onChange={(e) => onFxScale(Number(e.target.value))} />
              </label>

              <label className="tb-prefs-row tb-prefs-row--col">
                <span>动画速度 <b>{animSpeed.toFixed(2)}×</b></span>
                <input className="tb-prefs-range" type="range" min={0.5} max={2} step={0.05} value={animSpeed} onChange={(e) => onAnimSpeed(Number(e.target.value))} />
              </label>

              {hasDoc && <details className="tb-cam">
                <summary>全局口播视频（运镜卡共用）</summary>
                <input
                  ref={camRef}
                  type="file"
                  accept="video/*"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    pickCam(e.target.files?.[0] ?? null);
                    if (camRef.current) camRef.current.value = "";
                  }}
                />
                <div className="video-row">
                  <button
                    className="video-btn"
                    disabled={camUploading}
                    onClick={() => camRef.current?.click()}
                  >
                    {camUploading ? "⏳ 上传中…" : cam ? "🎥 换全局口播" : "🎥 传口播(一次全局用)"}
                  </button>
                  {cam && (
                    <button className="video-btn video-btn--clear" disabled={camUploading} onClick={() => onSetCam("")}>
                      清除
                    </button>
                  )}
                </div>
                {cam && <div className="demo-src">{cam}</div>}

              </details>}
              </> : <>
              <div className="tb-prefs-scope">只改变操作界面或预览辅助线，不进入导出文件。</div>
              {hasVideo && (
                <label className="tb-prefs-row tb-prefs-row--col">
                  <span>预览视频缩放 <b>{Math.round(videoScale * 100)}%</b></span>
                  <input className="tb-prefs-range" type="range" min={1} max={2} step={0.02} value={videoScale} onChange={(e) => onVideoScale(Number(e.target.value))} />
                </label>
              )}

              {hasVideo && <button className="tb-mini" disabled={videoBusy} onClick={() => onVideo(null)}>清除预览视频</button>}
              {/* 风格/配色本来摆在顶栏里,两个下拉占掉近 300px —— 控件大一档的
                  Material/终端/粗野一上身,读数区就被挤没了。外观是设一次就不动的
                  东西,收进这里最合适。 */}
              <div className="tb-prefs-row">
                <span>编辑台风格</span>
                <select
                  className="tb-prefs-ctl"
                  aria-label="编辑台风格" value={form}
                  onChange={(e) => onForm(e.target.value)}
                  title="风格:换编辑台的形状骨架(圆角/边框/控件长相),不影响导出画面"
                >
                  {FORMS.map((f) => (
                    <option key={f.id} value={f.id} title={f.hint}>
                      ◱ {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="tb-prefs-row">
                <span>编辑台配色</span>
                <select
                  className="tb-prefs-ctl"
                  aria-label="编辑台配色" value={palette}
                  onChange={(e) => onPalette(e.target.value)}
                  title="配色:换编辑台的颜色,不影响导出画面。任何配色都能配任何风格"
                >
                  {PALETTES.map((c) => (
                    <option key={c.id} value={c.id}>
                      🎨 {c.name}
                      {c.id === mate ? " · 原配" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="tb-prefs-row">
                <span>安全区参考线</span>
                <button
                  className={`switch ${showGuides ? "is-on" : ""}`}
                  role="switch"
                  aria-label="安全区参考线" aria-checked={showGuides}
                  onClick={onToggleGuides}
                >
                  <span className="switch-knob" />
                </button>
              </div>

              <div className="tb-prefs-row">
                <span>人物占位</span>
                <button
                  className={`switch ${showPerson ? "is-on" : ""}`}
                  role="switch"
                  aria-label="人物占位" aria-checked={showPerson}
                  onClick={onTogglePerson}
                >
                  <span className="switch-knob" />
                </button>
              </div>
              </>}
              </div>,
              document.body,
            )}
        </div>
        {tab === "edit" ? (
          <>
            <button className="tb-btn" onClick={onPlayPause} aria-keyshortcuts="Space" disabled={duration <= 0}>
              {playing ? "⏸ 暂停" : "▶ 播放"}
            </button>
            <button className="tb-btn" onClick={onReset}>
              归零
            </button>
            <button className="tb-btn" onClick={onToggleMute} title="视频声音">
              {muted ? "静音" : "声音"}
            </button>

            <button className="tb-btn tb-sync" disabled={busy || !canSync} onClick={() => void sync()}
              title={!canSync ? "先导入字幕或编排" : [note, "将当前工程写入 exports/当前编排.json"].filter(Boolean).join("\n")}>
              {busy ? "处理中…" : synced && !aiReady ? "✓ 已同步" : synced === false ? "⇄ 同步给 AI · 有改动" : "⇄ 同步给 AI"}
              {synced === false && !busy && <span className="tb-dot" aria-hidden="true" />}
            </button>
            <button className={`tb-btn${aiReady ? " tb-btn--ai-ready" : ""}`} disabled={busy}
              onClick={() => void pull()} title="读回 AI 修改的编排，可撤销">
              {aiReady ? "↓ 取回 · AI 改好了" : "↓ 取回"}
            </button>
          </>
        ) : (
          <button className="tb-btn" onClick={onReplay}>↺ 重放动画</button>
        )}
        <div className="tb-import" ref={importRef}>
          <button
            ref={importBtnRef}
            className={`tb-btn ${importOpen ? "is-on" : ""}`}
            onClick={openImport}
            aria-expanded={importOpen}
            aria-haspopup="menu"
          >
            导入 <span aria-hidden="true">⌄</span>
          </button>
          {importOpen && createPortal(
            <div className="tb-import-pop" ref={importPopRef} style={{ ...importPos, maxHeight: `calc(100dvh - ${importPos.top + 12}px)` }} role="menu" aria-label="导入">
              <div className="tb-import-title">导入素材与编排</div>
              <div className="tb-action-list">
                <button role="menuitem" title="支持 .json 和 .overlaypack 工程包" onClick={() => runImport(() => jsonRef.current?.click())}>导入编排 JSON / 工程包</button>
                <button role="menuitem" onClick={() => runImport(() => srtRef.current?.click())}>{hasSrt ? "更换字幕 SRT" : "导入字幕 SRT"}</button>
                <button role="menuitem" disabled={videoBusy} onClick={() => runImport(() => videoRef.current?.click())}>{videoBusy ? "上传中…" : hasVideo ? "更换视频" : "导入视频"}</button>
                <button role="menuitem" onClick={() => runImport(onLoadDemo)}>载入示例编排</button>
              </div>
            </div>,
            document.body,
          )}
        </div>

        <button className="tb-btn" onClick={onFinish} disabled={!hasDoc || busy || exporting || videoBusy || camUploading}
          title="同步后归档本期并清空编辑台">✓ 完成本期，开新一期</button>
        <button className="tb-btn tb-btn--primary" onClick={onExport}
          aria-haspopup="dialog" title="保存工程、下载编排 JSON 或导出视频">{exporting ? "导出中…" : "导出"}</button>
      </div>
      <input ref={srtRef} type="file" accept=".srt,text/plain" hidden
        onChange={e => { onImportSrt(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      <input
        ref={jsonRef}
        type="file"
        accept=".json,.overlaypack,application/json"
        style={{ display: "none" }}
        onChange={(e) => {
          onImportJson(e.target.files?.[0] ?? null);
          if (jsonRef.current) jsonRef.current.value = "";
        }}
      />
      <input
        ref={videoRef}
        type="file"
        accept="video/*"
        style={{ display: "none" }}
        onChange={(e) => {
          onVideo(e.target.files?.[0] ?? null);
          if (videoRef.current) videoRef.current.value = "";
        }}
      />
    </div>
  );
}
