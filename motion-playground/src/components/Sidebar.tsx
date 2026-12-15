import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EffectDef, VisualTag } from "../effects/types";
import { VISUAL_TAGS } from "../effects/types";
import { EFFECT_GROUPS, EFFECTS } from "../effects/registry";
import { PROMO_URL } from "../promo";
import { kindColor } from "../effects/kindColor";
import type { OverlayDoc } from "../overlay/types";
import type { SrtLine } from "../overlay/srt";
import type { StudioTab } from "./TopBar";

// 基础版精修卡筛选沿用原展示栏的 ID，不重复列出卡片。
const OPUS_IDS = ["rank-bars", "odometer", "versus-card", "quote-lockup", "checklist", "blur-text", "chapter-bar", "pin-board", "stat-proof", "ring-metric", "growth-curve", "punch-pill", "step-timeline", "term-card", "ui-callout", "type-shift", "entity-chips", "focus-card", "terminal-3d"];

interface SidebarProps {
  tab: StudioTab;
  effects: EffectDef<any>[];
  shown: number;
  selectedId: string;
  onSelect: (id: string) => void;
  onReplay: () => void;
  overlay: OverlayDoc | null;
  selCardId: string | null;
  /** 字幕稿:点句跳转,标记有没有卡覆盖 */
  srt: SrtLine[] | null;
  curT: number;
  onSeek: (t: number) => void;
  onImportSrt: (file: File | null) => void;
  onSelectCard: (id: string) => void;
  onClearSrt: () => void;
  onClearOverlay: () => void;
}

function fmtT(t: number) {
  const m = Math.floor(t / 60);
  const s = (t % 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

const knownIds = new Set(EFFECTS.map(e => e.id));

// 两个版本共用浏览器偏好，只在显示时过滤，写回时保留当前版本没有的卡。
function loadIds(key: string, fallback: string[] = []): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(ids) ? [...new Set(ids.filter(id => typeof id === "string"))] : [];
  } catch { return fallback; }
}

export function Sidebar({
  tab,
  effects,
  shown,
  selectedId,
  onSelect,
  onReplay,
  overlay,
  selCardId,
  srt,
  curT,
  onSeek,
  onImportSrt,
  onSelectCard,
  onClearSrt,
  onClearOverlay,
}: SidebarProps) {
  const srtRef = useRef<HTMLInputElement>(null);
  // 编辑台左栏视图:卡片列表 / 字幕稿
  const [view, setView] = useState<"cards" | "srt">("cards");
  // 效果库搜索:按名字/kind/用途描述过滤
  const [fxQuery, setFxQuery] = useState("");

  const [fxCategory, setFxCategory] = useState("");
  const [fxTag, setFxTag] = useState<VisualTag | "">("");
  const [fxMine, setFxMine] = useState<"" | "favorites" | "recent" | "refined">("");
  const [recentIds, setRecent] = useState<string[]>(() => loadIds("overlayStudioRecentEffects"));
  const pickEffect = useCallback((id: string) => {
    onSelect(id);
    const next = [id, ...loadIds("overlayStudioRecentEffects", recentIds).filter(item => item !== id)].slice(0, 20);
    setRecent(next);
    try { localStorage.setItem("overlayStudioRecentEffects", JSON.stringify(next)); } catch { /* session only */ }
  }, [onSelect, recentIds]);
  const [compact, setCompact] = useState(() => {
    try { return localStorage.getItem("overlayStudioFxCompact") === "1"; } catch { return false; }
  });
  const toggleCompact = () => {
    setCompact(!compact);
    try { localStorage.setItem("overlayStudioFxCompact", compact ? "0" : "1"); } catch { /* session only */ }
  };
  const [favoriteIds, setFavorites] = useState<string[]>(() => loadIds("overlayStudioFavoriteEffects"));
  const recent = useMemo(() => recentIds.filter(id => knownIds.has(id)), [recentIds]);
  const favorites = useMemo(() => favoriteIds.filter(id => knownIds.has(id)), [favoriteIds]);
  const toggleFavorite = (id: string) => {
    const stored = loadIds("overlayStudioFavoriteEffects", favoriteIds);
    const next = stored.includes(id) ? stored.filter(x => x !== id) : [...stored, id];
    setFavorites(next);
    try { localStorage.setItem("overlayStudioFavoriteEffects", JSON.stringify(next)); } catch { /* session only */ }
  };
  // 分组收起:卡全摊开要一直往下滑,收起哪几组记在本机
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("overlayStudioCollapsedGroups") || "[]");
      return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  });
  const saveCollapsed = (next: string[]) => {
    setCollapsedGroups(next);
    try {
      localStorage.setItem("overlayStudioCollapsedGroups", JSON.stringify(next));
    } catch {
      /* 无存储权限时仅保留会话 */
    }
  };
  const fxKw = fxQuery.trim().toLowerCase();

  const anyFilter = !!(fxKw || fxCategory || fxTag || fxMine);
  const matchingGroups = useMemo(() => {
    const terms = fxKw.split(/\s+/);
    const pool = fxMine === "favorites" ? favorites : fxMine === "recent" ? recent : fxMine === "refined" ? OPUS_IDS : null;
    return EFFECT_GROUPS
      .map(g => ({
        title: g.title,
        effects: g.effects.filter(e => {
          if (pool && !pool.includes(e.id)) return false;
          if (fxTag && !e.tags?.includes(fxTag)) return false;
          const text = [g.title, e.name, e.id, e.description, ...(e.tags ?? [])].join(" ").toLowerCase();
          return terms.every(term => text.includes(term));
        }),
      }));
  }, [fxKw, fxMine, fxTag, recent, favorites]);
  const fxGroups = useMemo(() => {
    const groups = matchingGroups.filter(g => g.effects.length && (!fxCategory || g.title === fxCategory));
    const order = fxMine === "recent" ? recent : fxMine === "favorites" ? favorites : null;
    if (!order || !groups.length) return groups;
    const list = groups.flatMap(g => g.effects).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return [{ title: fxMine === "recent" ? "最近使用" : "我的收藏", effects: list }];
  }, [matchingGroups, fxCategory, fxMine, recent, favorites]);
  const fxTotal = fxGroups.reduce((total, group) => total + group.effects.length, 0);
  // 筛选时自动展开结果，清空筛选后恢复原先折叠状态。
  const canCollapse = !anyFilter;
  const isCollapsed = useCallback((title: string) => canCollapse && collapsedGroups.includes(title), [canCollapse, collapsedGroups]);
  const toggleGroup = (title: string) =>
    saveCollapsed(isCollapsed(title) ? collapsedGroups.filter((x) => x !== title) : [...collapsedGroups, title]);
  const allCollapsed = fxGroups.every((g) => collapsedGroups.includes(g.title));
  const fxListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (tab === "library") fxListRef.current?.scrollTo(0, 0);
  }, [tab, fxCategory, fxKw, fxTag, fxMine]);
  const stats = useMemo(() => {
    if (!overlay?.cards.length) return null;
    const events = overlay.cards.flatMap(c => [[c.start, 1], [c.end, -1]])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let count = 0, peak = 0;
    for (const [, delta] of events) {
      count += delta;
      peak = Math.max(count, peak);
    }
    const minutes = Math.max(0.1, Math.max(...overlay.cards.map(c => c.end)) / 60);
    return { peak, perMin: (overlay.cards.length / minutes).toFixed(1) };
  }, [overlay]);
  // ↑ ↓ = 上一张 / 下一张卡,两个模式都能用:
  // 效果库走过滤后的卡片库,编辑台走时间轴上的卡(和点一下一样,播放头跟着跳过去)。
  // 编辑台的「字幕稿」视图不接管方向键 —— 那儿没有"卡"这个东西。
  useEffect(() => {
    const inLib = tab === "library";
    if (!inLib && view !== "cards") return;
    const ids = inLib
      ? [...new Set(fxGroups.filter((g) => !isCollapsed(g.title)).flatMap((g) => g.effects.map((x) => x.id)))] // 收起的组跳过;展示栏的卡在原分组里也有,去重
      : (overlay?.cards ?? []).map((c) => c.id);
    if (ids.length === 0) return;
    const curId = inLib ? selectedId : selCardId;
    const pick = inLib ? pickEffect : onSelectCard;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      const el = e.target as HTMLElement;
      // 搜索框是例外:搜完卡光标就留在框里,这时候按 ↑↓ 正是最想换卡的时刻。
      // 其余输入框(参数面板那些数字框)照旧让位 —— 那儿的 ↑↓ 是加减数值。
      if (el.closest("dialog, .tb-import-pop, .tb-prefs-pop")) return;
      const inFxSearch = el.closest(".fx-search") !== null;
      if (!inFxSearch && (el.isContentEditable || el.closest("input, textarea, select")))
        return;
      e.preventDefault(); // 否则浏览器会顺手滚一下列表
      const cur = ids.indexOf(curId ?? "");
      const next =
        cur < 0 ? 0 : Math.min(Math.max(cur + (e.key === "ArrowDown" ? 1 : -1), 0), ids.length - 1);
      if (ids[next] !== curId) pick(ids[next]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tab, view, fxGroups, overlay, selectedId, selCardId, pickEffect, onSelectCard, isCollapsed]);
  // 选中的卡跟着滚进可视区(键盘连按时不会走丢;鼠标点的那张本来就在屏幕上,不会乱跳)
  useEffect(() => {
    fxListRef.current?.querySelector(".fx-item.is-on")?.scrollIntoView({ block: "nearest" });
  }, [tab, view, selectedId, selCardId]);
  return (
    <aside className="panel panel-left">
      {tab === "edit" ? (
        /* 编辑台:卡片列表 / 字幕稿 双视图 */
        <>
          <div className="side-tabs">
            <button
              className={`side-tab ${view === "cards" ? "is-on" : ""}`}
              onClick={() => setView("cards")}
            >
              卡片 {overlay?.cards.length ?? 0}
            </button>
            <button
              className={`side-tab ${view === "srt" ? "is-on" : ""}`}
              onClick={() => setView("srt")}
            >
              字幕稿 {srt?.length ?? 0}
            </button>

            {view === "srt" && !!srt?.length && (
              <button className="tl-clear" onClick={onClearSrt}>清空字幕稿</button>
            )}
          </div>
          {view === "cards" && overlay && (
            <details className="side-more">
              <summary>编排操作</summary>
              {stats && <div className="side-stats">
                同屏 {shown} 张 · 峰值 {stats.peak} 张 · 密度 {stats.perMin} 张/分钟
                {selCardId && <div>选中 {selCardId}</div>}
              </div>}
              <button onClick={onClearSrt} disabled={!srt?.length}>只清字幕稿（卡片不动）</button>
              <button onClick={onClearOverlay}>清空卡片与字幕稿</button>
            </details>
          )}
          <input
            ref={srtRef}
            type="file"
            accept=".srt"
            style={{ display: "none" }}
            onChange={(e) => {
              onImportSrt(e.target.files?.[0] ?? null);
              if (srtRef.current) srtRef.current.value = "";
            }}
          />
          {view === "cards" ? (
            <div className="fx-list" ref={fxListRef}>
              {overlay && overlay.cards.length > 0 ? (
                overlay.cards.map((c, i) => {
                  const def = effects.find((e) => e.id === c.kind);
                  return (
                    <button
                      key={c.id}
                      className={`fx-item fx-item--row ${c.id === selCardId ? "is-on" : ""}`}
                      onClick={() => onSelectCard(c.id)}
                    >
                      <span className="fx-idx">{String(i + 1).padStart(2, "0")}</span>
                      <span className="fx-meta">
                        <span className="fx-name">
                          <i className="fx-dot" style={{ background: kindColor(c.kind) }} />
                          {def?.description.split(" · ")[0] || def?.name || c.kind}
                        </span>
                        <span className="fx-name-en">{def?.name ?? c.kind}</span>
                      </span>
                      <span className="fx-time">
                        {fmtT(c.start)}–{fmtT(c.end)}
                      </span>
                    </button>
                  );
                })
              ) : (
                <div className="fx-empty">
                  还没有卡片。
                  <br />从顶栏「导入」载入编排 JSON，
                  <br />或去 ✨ 效果库挑一张 ➕ 加进来。
                </div>
              )}
            </div>
          ) : (
            <div className="fx-list">
              {srt && srt.length > 0 ? (
                srt.map((line, i) => {
                  const now = curT >= line.start && curT < line.end;
                  const covered = overlay?.cards.some(
                    (c) => c.start < line.end && c.end > line.start,
                  );
                  return (
                    <button
                      key={i}
                      className={`srt-line ${now ? "is-now" : ""}`}
                      onClick={() => onSeek(line.start + 0.01)}
                      title={covered ? "这句已有卡覆盖" : "这句还没有卡"}
                    >
                      <span className="srt-time">
                        {fmtT(line.start)}
                        <span
                          className={`srt-dot ${covered ? "is-covered" : ""}`}
                        />
                      </span>
                      <span className="srt-text">{line.text}</span>
                    </button>
                  );
                })
              ) : (
                <div className="fx-empty">
                  还没有字幕稿。
                  <br />
                  <button
                    className="video-btn"
                    style={{ marginTop: 10 }}
                    onClick={() => srtRef.current?.click()}
                  >
                    📄 导入 SRT
                  </button>
                  <br />
                  (或直接把 .srt 拖进窗口)
                  <br />
                  点一句就跳到那个时间;
                  <br />
                  亮点 = 这句已有卡覆盖。
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="panel-title">效果库 <span className="panel-sub">点击选用</span></div>
          <div className="fx-search">
            <input
              className="ctrl-input"
              type="search"
              aria-label="搜索卡片" placeholder="搜索卡名、用途或手感"
              value={fxQuery}
              onChange={(e) => setFxQuery(e.target.value)}
            />
          </div>

          <div className="fx-filters">
            <div className="fx-filter-row">
              <span className="fx-filter-label">内容</span>
              <div className="fx-chips">
                <button className={`fx-chip ${!fxCategory ? "is-on" : ""}`} onClick={() => setFxCategory("")}>全部</button>
                {matchingGroups.map(g => (
                  <button key={g.title} className={`fx-chip ${fxCategory === g.title ? "is-on" : ""}`}
                    onClick={() => setFxCategory(fxCategory === g.title ? "" : g.title)}>
                    {g.title}<span className="fx-chip-n">{g.effects.length}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="fx-filter-selects">
              <label className="fx-category">
                <span>手感</span>
                <select className="ctrl-input kind-select" aria-label="手感" value={fxTag} onChange={(e) => setFxTag(e.target.value as VisualTag | "")}>
                  <option value="">全部手感</option>
                  {(Object.keys(VISUAL_TAGS) as VisualTag[]).map((t) => (
                    <option key={t} value={t} title={VISUAL_TAGS[t]}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="fx-category">
                <span>我的</span>
                <select className="ctrl-input kind-select" aria-label="我的" value={fxMine} onChange={(e) => setFxMine(e.target.value as typeof fxMine)}>
                  <option value="">不限</option>
                  <option value="favorites">★ 收藏（{favorites.length}）</option>
                  <option value="recent">最近使用（{recent.length}）</option>
                  <option value="refined" title="Opus 精修动效卡">✦ 精修版（{effects.filter((e) => OPUS_IDS.includes(e.id)).length}）</option>
                </select>
              </label>

            </div>
            <div className="fx-filter-summary">
              <span>{anyFilter ? `符合条件 ${fxTotal} 张` : `全部 ${effects.length} 张`}</span>
              {anyFilter && <button onClick={() => { setFxCategory(""); setFxTag(""); setFxMine(""); setFxQuery(""); }}>✕ 清空筛选</button>}
            </div>
          </div>
          <div className="fx-view-bar">
            {canCollapse && <button onClick={() => saveCollapsed([
              ...collapsedGroups.filter(title => !fxGroups.some(g => g.title === title)),
              ...(allCollapsed ? [] : fxGroups.map(g => g.title)),
            ])}>
              {allCollapsed ? "全部展开" : "全部收起"}
            </button>}
            <button className={compact ? "is-on" : ""} aria-pressed={compact} onClick={toggleCompact}>紧凑</button>
          </div>
          <div className={`fx-list${compact ? " is-compact" : ""}`} ref={fxListRef}>
            {(() => {
              const groups = fxGroups;
              if (groups.length === 0)
                return <div className="fx-empty">{fxMine === "favorites" && !favorites.length
                  ? "点卡片旁的星标加入收藏"
                  : fxMine === "recent" && !recent.length ? "最近使用为空，选一张卡后会出现在这里。" : "没有匹配的卡片，请调整筛选条件"}</div>;
              let idx = 0;
              return groups.map((g) => (
                <div className="fx-group" key={g.title}>
                  {canCollapse ? (
                    <button
                      type="button"
                      className="fx-group-title fx-group-toggle"
                      aria-expanded={!isCollapsed(g.title)}
                      onClick={() => toggleGroup(g.title)}
                    >
                      <span>
                        <i className="fx-group-caret">{isCollapsed(g.title) ? "▸" : "▾"}</i>
                        {g.title}
                      </span>
                      <span className="fx-group-count">{g.effects.length}</span>
                    </button>
                  ) : (
                    <div className="fx-group-title">
                      {g.title}
                      <span className="fx-group-count">{g.effects.length}</span>
                    </div>
                  )}
                  {/* 收起的组也把编号占上,展开别的组时编号不会跳 */}
                  {isCollapsed(g.title) ? ((idx += g.effects.length), null) : g.effects.map((e) => {
                    idx += 1;
                    return (
                      <div key={e.id} className="fx-library-row">
                        <button
                          className={`fx-item ${e.id === selectedId ? "is-on" : ""}`}
                          onClick={() => pickEffect(e.id)}
                        >
                          <span className="fx-idx">{String(idx).padStart(2, "0")}</span>
                          <span className="fx-meta">
                            <span className="fx-name">
                              <i className="fx-dot" style={{ background: kindColor(e.id) }} />
                              {e.description.split(" · ")[0] || e.name}
                            </span>
                            <span className="fx-name-en">{e.name}</span>
                            <span className="fx-desc">{e.description}</span>
                            {e.tags?.length ? (
                              <span className="fx-tags">
                                {e.tags.map((t) => (
                                  <span
                                    key={t}
                                    className={`fx-tag ${fxTag === t ? "is-on" : ""}`}
                                    role="button"
                                    tabIndex={-1}
                                    title={`只看「${t}」的卡`}
                                    onClick={(ev) => {
                                      ev.stopPropagation();
                                      setFxTag(fxTag === t ? "" : t);
                                    }}
                                  >
                                    {t}
                                  </span>
                                ))}
                              </span>
                            ) : null}
                          </span>
                        </button>

                        <button title={favorites.includes(e.id) ? "取消收藏" : "收藏"} aria-pressed={favorites.includes(e.id)}
                          className={`fx-favorite ${favorites.includes(e.id) ? "is-on" : ""}`}
                          aria-label={`${favorites.includes(e.id) ? "取消收藏" : "收藏"} ${e.name}`}
                          onClick={() => toggleFavorite(e.id)}>{favorites.includes(e.id) ? "★" : "☆"}</button>
                      </div>
                    );
                  })}
                </div>
              ));
            })()}
            {/* 列表末尾的入口:人正在翻卡、正在找"有没有更合适的表达"的时候才遇到。
                搜索状态下不出现 —— 那时他要的是某一张具体的卡,不是版本对比。
                地址为空时整块不渲染。 */}
            {PROMO_URL && !fxQuery ? (
              <a className="fx-promo" href={PROMO_URL} target="_blank" rel="noreferrer"
                aria-label="升级 Pro（在新标签页打开官网购买页）">
                <span className="fx-promo-t">升级 Pro ↗</span>
                <span className="fx-promo-d">
                  前往官网购买专业版卡库和编排 Skill
                </span>
              </a>
            ) : null}
          </div>
        </>
      )}

      {tab === "library" && <div className="sidebar-foot">
        <button className="play-btn" onClick={onReplay}><span className="play-tri" /> 重放动画</button>
      </div>}
    </aside>
  );
}
