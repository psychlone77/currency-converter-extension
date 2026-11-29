export type TourStepId =
  | "header-controls"
  | "pause-controls"
  | "site-strip"
  | "currency-pair"
  | "quick-convert"
  | "settings-btn";

export interface TourStep {
  id: TourStepId;
  title: string;
  description: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: "header-controls",
    title: "Global Controls",
    description: "Switch theme, open the Side Panel, or jump into Settings from the top bar.",
  },
  {
    id: "pause-controls",
    title: "Pause Site or Turn Off",
    description:
      "Use Pause in the site bar to disable conversion on just this website, or flip the top-right switch to turn ExChangeIt off globally.",
  },
  {
    id: "site-strip",
    title: "Current Website Bar",
    description:
      "Shows the auto-detected currency for the active website and lets you reset a manual override.",
  },
  {
    id: "currency-pair",
    title: "Auto vs. Manual Currency",
    description:
      "ExChangeIt auto-detects each site's currency. Switch to Manual to override just this website, or swap currencies anytime.",
  },
  {
    id: "quick-convert",
    title: "Quick Convert",
    description: "Type into either field to convert amounts both ways.",
  },
  {
    id: "settings-btn",
    title: "Settings & Replay",
    description:
      "Customize price display, split-element detection, tooltips, or replay setup and this tour anytime.",
  },
];
