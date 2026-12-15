import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";

const defaults = { left: 320, right: 340 };
type Side = keyof typeof defaults;
const keys = { left: "overlayStudioLeftPanelWidth", right: "overlayStudioRightPanelWidth" };
const min = 240, max = 640;

function readWidth(side: Side) {
  try {
    const width = Number(localStorage.getItem(keys[side]));
    if (width >= min && width <= max) return width;
  } catch { /* 本次会话仍可调整 */ }
  return defaults[side];
}

export function usePanelLayout() {
  const body = useRef<HTMLDivElement>(null);
  const [preferred, setPreferred] = useState(() => ({ left: readWidth("left"), right: readWidth("right") }));
  const [available, setAvailable] = useState(window.innerWidth - 280);
  useLayoutEffect(() => {
    const el = body.current!;
    const measure = () => {
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      setAvailable(Math.max(min * 2, el.clientWidth - 2 * gap - 280));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // 小窗口临时等量缩窄两栏。窗口放大后仍按用户的原始偏好显示。
  const excess = Math.max(0, preferred.left + preferred.right - available);
  const left = Math.max(min, Math.min(available - min, preferred.left - Math.floor(excess / 2)));
  const widths = { left, right: Math.max(min, Math.min(preferred.right, available - left)) };
  const style = {
    "--left-panel-width": widths.left + "px",
    "--right-panel-width": widths.right + "px",
  } as CSSProperties;

  function separator(side: Side) {
    const isLeft = side === "left";
    const other = isLeft ? "right" : "left";
    const limit = Math.min(max, available - widths[other]);
    const resize = (width: number, persist: boolean) => {
      const size = Math.max(min, Math.min(Math.round(width), limit));
      setPreferred({ ...widths, [side]: size });
      if (persist) {
        try {
          localStorage.setItem(keys[side], String(size));
          if (widths[other] !== readWidth(other)) localStorage.setItem(keys[other], String(widths[other]));
        } catch { /* 本次会话仍可调整 */ }
      }
    };
    const fromPointer = (x: number) => {
      const rect = body.current!.getBoundingClientRect();
      const halfGap = (parseFloat(getComputedStyle(body.current!).columnGap) || 0) / 2;
      return (isLeft ? x - rect.left : rect.right - x) - halfGap;
    };
    return <div role="separator" aria-label={isLeft ? "左栏宽度" : "右栏宽度"}
      aria-orientation="vertical" tabIndex={0} aria-valuenow={widths[side]} aria-valuemin={min} aria-valuemax={limit}
      className={`panel-resize panel-resize-${side}`}
      onDoubleClick={() => resize(defaults[side], true)}
      onKeyDown={e => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        e.stopPropagation();
        resize(widths[side] + ((e.key === "ArrowRight") === isLeft ? 16 : -16), true);
      }}
      onPointerDown={e => {
        if (e.button !== 0) return;
        // 防止双击选中文字后，下一次拖动触发浏览器的原生拖放和文件导入。
        e.preventDefault();
        e.currentTarget.focus({ preventScroll: true });
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) resize(fromPointer(e.clientX), false);
      }}
      onPointerUp={e => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) resize(fromPointer(e.clientX), true);
      }}
    />;
  }
  return { body, style, separator };
}
