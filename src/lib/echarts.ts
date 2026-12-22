// Shared ECharts setup for the analyzer: the theme colours and the lifecycle of one chart.
// Each chart registers its own chart type and components, so that unused parts stay out of the bundle.
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([CanvasRenderer]);

export type { ECharts } from "echarts/core";
export { echarts };

export type ThemeColors = {
  ink: string;
  muted: string;
  surface: string;
  gold: string;
};

/** The theme colours of this moment. They change with [data-theme]. */
export function themeColors(): ThemeColors {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    ink: v("--color-ink"),
    muted: v("--color-quiet"),
    surface: v("--color-surface"),
    gold: v("--color-lapis"),
  };
}

/** Starts a chart that follows the size of `el`. Call `dispose` before the page goes away. */
export function mountChart(el: HTMLElement) {
  const chart = echarts.init(el, null, { renderer: "canvas" });
  const sizeWatch = new ResizeObserver(() => chart.resize());
  sizeWatch.observe(el);
  return {
    chart,
    dispose: () => {
      sizeWatch.disconnect();
      chart.dispose();
    },
  };
}
