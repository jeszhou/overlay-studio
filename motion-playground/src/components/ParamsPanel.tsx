import { type ReactNode, useEffect, useRef, useState } from "react";
import { uploadErrText } from "../uploadErr";
import type { Control, EffectDef } from "../effects/types";
import { EFFECT_GROUPS } from "../effects/registry";
import { kindColor } from "../effects/kindColor";
import {CardPresets} from "./CardPresets";
import type { OverlayCard } from "../overlay/types";
import { BREATH_STILL } from "../effects/breath";

interface ParamsPanelProps {
  /** 查不到时是 undefined:编排里可能混进不认识的卡,
      面板要能说清楚,不能崩 —— 见下面的 pp-empty 分支 */
  effect: EffectDef<any> | undefined;
  params: any;
  onChange: (key: string, value: unknown) => void;
  /** 时间轴模式:当前选中的卡片(可编辑出现/消失时间) */
  card?: OverlayCard | null;
  /** 时间轴模式但没选卡:显示空状态引导 */
  editMode?: boolean;
  onTimeChange?: (key: "start" | "end", value: number) => void;
  /** 时间轴模式:把选中卡片替换成另一种特效 */
  onKindChange?: (kind: string) => void;
  /** 叠放:把选中卡片在渲染顺序里往上/下挪(只和同时出现的卡换先后) */
  onLayer?: (dir: "up" | "down" | "top" | "bottom") => void;
  /** 选中卡在"同时出现的卡"里排第几层(1 = 最底下) */
  layer?: { index: number; total: number };
  /** 时间轴模式:删除选中卡片 */
  onDelete?: (id: string) => void;
  /** 效果库模式:把当前效果(连同调好的参数)插到时间轴的当前时刻 */
  onAddToTimeline?: () => void;
  /** 效果库模式:插入落点(秒),写进按钮文案让人按之前就知道加到哪 */
  addAt?: number;
  /** 效果库模式:插入后这张卡多长(秒),同样写进文案 */
  addSec?: number;
  /** 整片呼吸感(doc.breath):单卡「呼吸感」开关没设时跟随它 */
  globalBreath?: boolean;
}

/** 落点文案用的 m:ss.s */
function fmt(t: number) {
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

/** 所有卡片通用的大小滑块(画布滚轮同步改这个值)
    上限 2 → 3:贴边卡按自己的固定尺寸画,
    想让它在 1920×1080 里占到半屏,2 倍不够用。 */
const SCALE_CONTROL: Control = {
  key: "scale",
  label: "卡片大小",
  type: "range",
  min: 0.4,
  max: 3,
  step: 0.05,
  unit: "×",
};

/** 所有卡片通用的速度滑块(只影响这一张卡的动画节奏) */
const SPEED_CONTROL: Control = {
  key: "speed",
  label: "动画速度(此卡)",
  type: "range",
  min: 0.3,
  max: 3,
  step: 0.05,
  unit: "×",
};

/** 所有卡片通用的音效选择(导出时烤进 MOV 音轨;选中即试听) */
export const SFX_OPTIONS = [
  { label: "🔊 自动(按特效类型)", value: "" },
  { label: "🔇 无音效", value: "none" },
  { label: "轻点 pop", value: "pop-light" },
  { label: "弹出 pop", value: "pop" },
  { label: "连环 pop(多物弹入)", value: "pop-cluster" },
  { label: "大转场 嗖", value: "whoosh" },
  { label: "轻转场 嗖", value: "whoosh-soft" },
  { label: "打字声", value: "type" },
  { label: "点击", value: "click" },
  { label: "相机快门", value: "shutter" },
  { label: "翻页 叮", value: "chime" },
  { label: "达成铃", value: "ding" },
  { label: "重击(盖章/落锤)", value: "impact" },
  { label: "轻击", value: "hit-soft" },
  { label: "电子故障", value: "glitch" },
  { label: "魔法闪光", value: "sparkle" },
  { label: "数字上升", value: "rise" },
];

// 单卡盖过顶栏整片「呼吸感」:没设跟随全局,关掉就是这张卡不微动(见 effects/breath.tsx)
const BREATH_CONTROL: Control = { key: "breath", label: "呼吸感(此卡)", type: "toggle" };

const SFX_CONTROL: Control = {
  key: "sfx",
  label: "音效(出现时响,导出自动混入)",
  type: "select",
  options: SFX_OPTIONS,
};

/* ---- 参数分组:内容 / 节奏 / 样式 / 落位与大小 ----
   一目了然的关键:先改什么字,再对什么节奏,再挑什么样式,最后摆哪里 */
type Group = "content" | "timing" | "style" | "layout";

const GROUP_META: { id: Group; label: string; en: string }[] = [
  { id: "content", label: "内容", en: "CONTENT" },
  { id: "timing", label: "节奏", en: "TIMING" },
  { id: "style", label: "样式", en: "STYLE" },
  { id: "layout", label: "落位与大小", en: "LAYOUT" },
];

function groupOf(c: Control): Group {
  if (["offsetX", "offsetY", "position", "side", "corner", "scale"].includes(c.key))
    return "layout";
  if (c.key === "speed" || c.key === "sfx") return "timing";
  if (c.type === "range" && (c.unit === "ms" || c.unit === "s")) return "timing";
  if (c.type === "select" || c.type === "toggle" || c.type === "color") return "style";
  return "content";
}

/** 媒体路径控件:选文件 → 上传进 public/demo/ → 自动填路径(预览和导出都可用) */
function MediaRow({
  label,
  accept,
  noun,
  value,
  onChange,
}: {
  label: string;
  accept: string;
  noun: string;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const pick = async (file: File | null) => {
    if (!file || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setUploading(true);
    try {
      const res = await fetch(`/api/upload-demo?name=${encodeURIComponent(file.name)}`, {
        method: "POST",
        body: file,
        signal: controller.signal,
      });
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (data.ok) onChange(data.src);
      else alert(`❌ 上传失败:${data.error}`);
    } catch (e) {
      if (!controller.signal.aborted) alert(`❌ 上传失败:${uploadErrText(e)}`);
    } finally {
      pending.current = null;
      setUploading(false);
    }
  };
  return (
    <div className="ctrl">
      <div className="ctrl-head">
        <span>{label}</span>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={accept}
        style={{ display: "none" }}
        onChange={(e) => {
          pick(e.target.files?.[0] ?? null);
          if (fileRef.current) fileRef.current.value = "";
        }}
      />
      <div className="video-row">
        <button
          className="video-btn"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? "⏳ 上传中…" : value ? `📁 换${noun}` : `📁 选择${noun}`}
        </button>
        {/* 传错了要能撤:清空路径 = 这个位子空出来(空位不渲染,不会留空框) */}
        {Boolean(value) && (
          <button className="video-btn video-btn--clear" disabled={uploading} onClick={() => onChange("")}>
            ✕ 清除
          </button>
        )}
      </div>
      {Boolean(value) && <div className="demo-src">{String(value)}</div>}
    </div>
  );
}

/** 滑杆;control.precise 时额外给一个数字输入框,可按精确值手填(大范围下拖不到小值) */
function RangeRow({
  control,
  value,
  onChange,
}: {
  control: Extract<Control, { type: "range" }>;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const num = Number(value);
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (v: number) => Math.min(control.max, Math.max(control.min, v));
  return (
    <div className="ctrl">
      <div className="ctrl-head">
        <span>{control.label}</span>
        <span className="ctrl-val">
          {num}
          {control.unit ?? ""}
        </span>
      </div>
      <input
        type="range"
        min={control.min}
        max={control.max}
        step={control.step}
        value={num}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {control.precise && (
        <input
          type="number"
          className="ctrl-input"
          style={{ marginTop: 8 }}
          min={control.min}
          max={control.max}
          step={control.step}
          value={draft ?? String(num)}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            if (raw.trim() === "") return;
            const v = Number(raw);
            if (Number.isFinite(v)) onChange(clamp(v));
          }}
          onBlur={() => setDraft(null)}
        />
      )}
    </div>
  );
}

function ControlRow({
  control,
  value,
  onChange,
}: {
  control: Control;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  if (control.type === "range") {
    return <RangeRow control={control} value={value} onChange={onChange} />;
  }

  if (control.type === "color") {
    const v = /^#[0-9a-fA-F]{6}$/.test(String(value ?? "")) ? String(value) : "#000000";
    return (
      <label className="ctrl">
        <div className="ctrl-head">
          <span>{control.label}</span>
          <span className="ctrl-val">{v}</span>
        </div>
        {/* 原生取色器:面板里自带吸管,可直接吸屏幕颜色 */}
        <input
          type="color"
          className="ctrl-color"
          value={v}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    );
  }

  if (control.type === "text") {
    return (
      <label className="ctrl">
        <div className="ctrl-head">
          <span>{control.label}</span>
        </div>
        <input
          type="text"
          className="ctrl-input"
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    );
  }

  if (control.type === "textarea") {
    // div 而非 label:help 折叠面板的点击不能触发 label 的聚焦转发
    return (
      <div className="ctrl">
        <div className="ctrl-head">
          <span>{control.label}</span>
        </div>
        {control.help && (
          <details className="ctrl-help">
            <summary>📖 语法速查</summary>
            <pre>{control.help}</pre>
          </details>
        )}
        <textarea
          className="ctrl-input ctrl-textarea"
          rows={control.rows ?? 6}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    );
  }

  if (control.type === "select") {
    // 选项多的用原生下拉(分段按钮放不下);音效选中即试听
    if (control.options.length > 8) {
      return (
        <label className="ctrl">
          <div className="ctrl-head">
            <span>{control.label}</span>
          </div>
          <select
            className="ctrl-input kind-select"
            value={String(value ?? "")}
            onChange={(e) => {
              const v = e.target.value;
              onChange(v);
              if (control.key === "sfx" && v && v !== "none") {
                const a = new Audio(`/sfx/${v}.mp3`);
                a.volume = 0.6;
                a.play().catch(() => {});
              }
            }}
          >
            {control.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      );
    }
    return (
      <div className="ctrl">
        <div className="ctrl-head">
          <span>{control.label}</span>
        </div>
        <div className="seg">
          {control.options.map((opt) => (
            <button
              key={opt.value}
              className={`seg-btn ${value === opt.value ? "is-on" : ""}`}
              onClick={() => onChange(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // toggle
  return (
    <label className="ctrl ctrl-toggle">
      <span>{control.label}</span>
      <button
        className={`switch ${value ? "is-on" : ""}`}
        role="switch"
        aria-checked={Boolean(value)}
        onClick={() => onChange(!value)}
      >
        <span className="switch-knob" />
      </button>
    </label>
  );
}

/** 按 key 选择渲染器:camSrc = 口播视频上传器,其余走通用控件 */
function renderControl(
  c: Control,
  params: any,
  onChange: (key: string, value: unknown) => void,
  globalBreath = false,
) {
  if (c.key === "breath") {
    const own = params.breath as boolean | undefined;
    return (
      <div key={c.key}>
        <ControlRow control={c} value={own ?? globalBreath} onChange={(v) => onChange(c.key, v)} />
        <div className="ctrl-hint">
          {own === undefined ? "跟随顶栏「呼吸感」" : "本卡单独设置"}
          {own !== undefined && (
            <button type="button" className="video-btn" onClick={() => onChange(c.key, undefined)}>
              跟随全局
            </button>
          )}
        </div>
      </div>
    );
  }
  if (c.key === "camSrc")
    return (
      <MediaRow
        key={c.key}
        label="口播视频(烤进导出 · 需 H264)"
        accept="video/*"
        noun="口播文件"
        value={params[c.key]}
        onChange={(v) => onChange(c.key, v)}
      />
    );
  return (
    <ControlRow
      key={c.key}
      control={c}
      value={params[c.key]}
      onChange={(v) => onChange(c.key, v)}
    />
  );
}

/** 右栏每个参数区按需展开，避免一次把几十项控制同时堆到用户眼前。 */
function CollapsibleSection({
  title,
  en,
  defaultOpen = false,
  children,
  className = "",
}: {
  title: string;
  en: string;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`pp-sec pp-disclosure ${className}`}>
      <button
        type="button"
        className="pp-sec-head"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span>{title}</span>
        <i>{en}</i>
        <b className="pp-disclosure-chevron" aria-hidden="true">⌄</b>
      </button>
      {open && <div className="pp-sec-body">{children}</div>}
    </section>
  );
}

export function ParamsPanel({
  effect,
  params,
  onChange,
  card,
  editMode,
  onLayer,
  layer,
  onTimeChange,
  onKindChange,
  onDelete,
  onAddToTimeline,
  addAt = 0,
  addSec = 5,
  globalBreath = false,
}: ParamsPanelProps) {
  // 「更换特效」搜索词(卡片越来越多,先搜再换)
  const [kindQuery, setKindQuery] = useState("");

  const [paramQuery, setParamQuery] = useState("");
  const search = paramQuery.trim().toLowerCase();
  // 加入时间轴之后不再跳回编辑台,所以按钮自己要给一下「加成功了」的回执
  const [justAdded, setJustAdded] = useState(false);
  const addedTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (addedTimer.current !== null) window.clearTimeout(addedTimer.current);
  }, []);
  // 选中的卡是不认识的 kind(手改过的编排里可能出现)。
  // 以前这里是 EFFECTS.find(...)! 直接当它一定在,结果 effect.controls 读了个
  // undefined —— **整页白屏**,连哪张卡出问题都看不到。画布和导出早就写了
  // `if (!def) return null` 跳过,只有这块面板会炸。
  if (card && !effect) {
    return (
      <aside className="panel panel-right">
        <div className="pp-head">
          <span className="pp-kicker">单卡参数 · Card</span>
        </div>
        <div className="pp-empty">
          这张卡是 <b>{card.kind}</b>,
          <br />
          这里没有这种卡。
          <br />
          <br />
          它在画面上不会出现。用上面的
          <br />
          「更换特效」换一张,或直接删除。
        </div>
      </aside>
    );
  }

  // 兜底:上面两种情况之外 effect 一定在(效果库那条路查不到会退回 EFFECTS[0])。
  // 写出来是为了让类型检查替我们盯着下面几十处 effect.xxx —— 以后再有人往
  // 这块传 undefined,是编译期报错,不是用户那边白屏。
  if (!effect) return null;

  // 编辑台没选卡:给一个明确的空状态,而不是显示无关参数
  if (editMode && !card) {
    return (
      <aside className="panel panel-right">
        <div className="pp-head">
          <span className="pp-kicker">单卡参数 · Card</span>
        </div>
        <div className="pp-empty">
          在<b>时间轴色块</b>或<b>左栏卡片列表</b>里
          <br />
          点选一张卡,这里就能调它的
          <br />
          内容 / 节奏 / 样式 / 落位。
        </div>
      </aside>
    );
  }

  // 将卡片自己的控件和通用控件一起分组。
  const own = effect.controls;
  // 通用控件给卡自带的同名控件让位:卡自己带了 speed 这类同名控件时,
  // 再叠通用 SPEED_CONTROL 就是两个滑杆写同一个参数 + React 重复 key
  const ownKeys = new Set(own.map((c) => c.key));
  const universal = [
    ...(effect.id === "chapter-bar" ? [] : [SCALE_CONTROL]),
    ...(effect.id === "caption-track" ? [] : [SPEED_CONTROL]),
    SFX_CONTROL,
    ...("glass" in effect.defaults ? [
      {key:"glass",label:"玻璃底色",type:"select",options:[{value:"none",label:"关闭"},{value:"dark",label:"深色"},{value:"light",label:"浅色"}]},
      {key:"glassAlpha",label:"底色透明度（玻璃底色打开时生效）",type:"range",min:0,max:1,step:.05},
    ] as Control[] : []),
    {key:"shadow",label:"投影",type:"select",options:[{value:"none",label:"无"},{value:"soft",label:"柔和"},{value:"hard",label:"清晰"},{value:"outline",label:"描边"}]} as Control,
    ...(card && editMode && !BREATH_STILL.has(effect.id) ? [BREATH_CONTROL] : []),
  ].filter((c) => !ownKeys.has(c.key));
  const all: Control[] = [...own, ...universal];
  const grouped = new Map<Group, Control[]>();
  const matches = (...labels: string[]) => !search || labels.some(s => s.toLowerCase().includes(search));
  for (const c of all) {
    const g = groupOf(c);
    // 同一个 accent 控件在不同卡片上也叫「关键词颜色」「标注色」等。
    if (!matches(c.key, c.label, c.key === "accent" ? "强调色" : "", GROUP_META.find(item => item.id === g)!.label)) continue;
    if (!grouped.has(g)) grouped.set(g, []);
    grouped.get(g)!.push(c);
  }

  const renderGroup = (id: Group, defaultOpen = false) => {
    const items = grouped.get(id);
    if (!items?.length) return null;
    const { label, en } = GROUP_META.find(item => item.id === id)!;
    return (
      <CollapsibleSection key={id + (search ? "-search" : "")} title={label} en={en} defaultOpen={!!search || defaultOpen}>
        {items.map(c => renderControl(c, { ...params, scale: params.scale ?? 1, speed: params.speed ?? 1 }, onChange, globalBreath))}
      </CollapsibleSection>
    );
  };
  const swap = card && onKindChange && matches("更换特效", "换卡", "kind");
  const timing = card && onTimeChange && matches("出现", "消失", "时间", "时长", "start", "end");
  const dim = card && matches("讲过后处理", "变浅", "缩小", "dimAt", "dimMode");
  const layers = card && onLayer && layer && layer.total > 1 && matches("叠放", "层级", "layer");
  const presets = matches("我的样式预设");

  return (
    <aside className="panel panel-right">
      {/* 头部:我在调哪张卡 */}
      <div className="pp-head">
        <span className="pp-kicker">{card ? `单卡参数 · ${card.id}` : "效果模板"}</span>
        <span className="pp-name">
          <i className="fx-dot" style={{ background: kindColor(effect.id) }} />
          {effect.name}
          <em>{effect.description.split(" · ")[0]}</em>
        </span>
      </div>

      <div className="ctrl-list">
        <input className="ctrl-input" type="search" aria-label="搜索参数" placeholder="🔍 搜索这张卡的参数"
          value={paramQuery} onChange={e => setParamQuery(e.target.value)} />

        {search && !grouped.size && !swap && !timing && !dim && !layers && !presets && <small className="ctrl-hint">没有匹配的参数，试试其他关键词。</small>}
        {renderGroup("content", true)}
        {renderGroup("layout")}
        {renderGroup("style")}
        {swap && (
          <CollapsibleSection key={search ? "swap-search" : "swap"} title="更换特效" en="SWAP" defaultOpen={!!search}>
            <small className="ctrl-hint">保留时间和可复用的文案</small>
            <input
              className="ctrl-input"
              type="search"
              placeholder="🔍 先搜再换:名字 / 用途"
              value={kindQuery}
              onChange={(e) => setKindQuery(e.target.value)}
              style={{ marginBottom: 6 }}
            />
            <select
              className="ctrl-input kind-select"
              aria-label="更换特效" value={card.kind}
              onChange={(e) => onKindChange(e.target.value)}
            >
              {(() => {
                const kw = kindQuery.trim().toLowerCase();
                const hit = (e: EffectDef<any>) =>
                  !kw ||
                  e.id.toLowerCase().includes(kw) ||
                  e.name.toLowerCase().includes(kw) ||
                  e.description.toLowerCase().includes(kw) ||
                  e.id === card.kind; // 当前卡永远在列表里,select 才不会失配
                return EFFECT_GROUPS.map((g) => {
                  const list = (kw && g.title.toLowerCase().includes(kw)
                    ? g.effects
                    : g.effects.filter(hit));
                  if (list.length === 0) return null;
                  return (
                    <optgroup key={g.title} label={g.title}>
                      {list.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name} · {e.description}
                        </option>
                      ))}
                    </optgroup>
                  );
                });
              })()}
            </select>
          </CollapsibleSection>
        )}
        {timing && (
          <CollapsibleSection key={search ? "time-search" : "time"} title="出现与消失" en="TIME" defaultOpen>
            <div className="ctrl time-ctrl">
              <div className="ctrl-head">
                <span>起止时间（秒）</span>
                <span className="ctrl-val">{(card.end - card.start).toFixed(1)}s</span>
              </div>
              <div className="time-fields">
                <input
                  type="number"
                  className="ctrl-input"
                  step={0.1}
                  min={0}
                  aria-label="出现时间（秒）" value={card.start}
                  onChange={(e) => onTimeChange("start", Number(e.target.value))}
                />
                <span className="time-sep">→</span>
                <input
                  type="number"
                  className="ctrl-input"
                  step={0.1}
                  min={0}
                  aria-label="消失时间（秒）" value={card.end}
                  onChange={(e) => onTimeChange("end", Number(e.target.value))}
                />
              </div>
            </div>
          </CollapsibleSection>
        )}
        {dim && (
          <CollapsibleSection key={search ? "dim-search" : "dim"} title="讲过后处理" en="DIM" defaultOpen={!!search}>
            <div className="ctrl">
              <div className="ctrl-head">
                <span>讲过变浅时刻(秒,空 = 不变浅)</span>
              </div>
              <input
                type="number"
                className="ctrl-input"
                step={0.1}
                min={0}
                placeholder="到这秒后压暗让位,但不退场"
                value={typeof params.dimAt === "number" ? params.dimAt : ""}
                onChange={(e) =>
                  onChange("dimAt", e.target.value === "" ? undefined : Number(e.target.value))
                }
              />
              {typeof params.dimAt === "number" && (
                <div className="dim-mode-row">
                  {[
                    ["both", "变浅+缩小"],
                    ["fade", "只变浅"],
                    ["shrink", "只缩小"],
                  ].map(([v, label]) => (
                    <button
                      key={v}
                      className={`dim-mode-btn${((params.dimMode as string) || "both") === v ? " is-on" : ""}`}
                      onClick={() => onChange("dimMode", v === "both" ? undefined : v)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </CollapsibleSection>
        )}
        {presets && <CardPresets kind={effect.id}
          controls={all.filter(c => ["style", "layout"].includes(groupOf(c)) || c.key === "glassAlpha")}
          params={params} onApply={patch => Object.entries(patch).forEach(([k, v]) => onChange(k, v))} />}
        {renderGroup("timing", true)}

        {/* 叠放:画布按数组顺序画,排在后面的压在上面。这里只在"同时出现的卡"之间挪,
            跟不见面的卡换先后没有视觉意义。挪到头了按钮自动变灰。 */}
        {layers && (
          <CollapsibleSection key={search ? "layers-search" : "layers"} title="叠放" en="LAYER" defaultOpen={!!search}>
            <div className="ctrl">
              <div className="video-row">
                <button
                  className="video-btn"
                  disabled={layer.index >= layer.total}
                  onClick={() => onLayer("up")}
                  title="压到上面一张的前面"
                >
                  ⬆ 上移一层
                </button>
                <button
                  className="video-btn"
                  disabled={layer.index <= 1}
                  onClick={() => onLayer("down")}
                  title="退到下面一张的后面"
                >
                  ⬇ 下移一层
                </button>
              </div>
              <div className="video-row">
                <button
                  className="video-btn"
                  disabled={layer.index >= layer.total}
                  onClick={() => onLayer("top")}
                >
                  ⏫ 置顶
                </button>
                <button
                  className="video-btn"
                  disabled={layer.index <= 1}
                  onClick={() => onLayer("bottom")}
                >
                  ⏬ 置底
                </button>
              </div>
              <div className="demo-src">
                这一刻同屏 {layer.total} 张,它排第 {layer.index} 层(第 {layer.total} 层在最上面)
              </div>
            </div>
          </CollapsibleSection>
        )}

        {!search && card && onDelete && (
          <button className="del-card-btn" onClick={() => onDelete(card.id)}>
            🗑 删除这张卡(Delete)
          </button>
        )}
      </div>

      {/* 效果库的终点动作:挑卡 → 看画面 → 调参 → 加入,一条从左到右的流水线,
          按钮就长在流水线末端(以前它在顶栏,跟画布比例那些「只改怎么看」的
          配置混在一起)。文案写全落点和时长,按之前就知道会发生什么。
          加完不跳回编辑台 —— 时间轴本来两个模式都常驻,新卡在轨道上看得见,
          停在原地才能连着加好几张。 */}
      {!editMode && onAddToTimeline && (
        <div className="pp-foot">
          <button
            className={`pp-add-btn ${justAdded ? "is-done" : ""}`}
            onClick={() => {
              onAddToTimeline();
              setJustAdded(true);
              if (addedTimer.current !== null) window.clearTimeout(addedTimer.current);
              addedTimer.current = window.setTimeout(() => setJustAdded(false), 1400);
            }}
          >
            {justAdded ? "✓ 已加入,可以接着加下一张" : `＋ 加到 ${fmt(addAt)},时长 ${addSec} 秒`}
          </button>
        </div>
      )}
    </aside>
  );
}
