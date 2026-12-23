import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  ArcElement,
  TimeScale,
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, ArcElement, Tooltip, Legend, TimeScale);

export const CHART_COLORS = {
  red: "#c6371f",
  maroon: "#7a2412",
  good: "#2b7a4b",
  blue: "#2a78d6",
  warn: "#b4790c",
  inkSoft: "#75695a",
};
