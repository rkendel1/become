/**
 * @react-native-community/datetimepicker has no web version. BECOME uses it for one thing, a routine's time of day;
 * the browser's own time field does that, with the same props and the same `onValueChange(event, date)` answer.
 */
import { createElement } from "react";

type Props = { value: Date; onValueChange?: (event: unknown, date: Date) => void; onChange?: (event: unknown, date?: Date) => void; accentColor?: string; testID?: string };
const two = (n: number) => String(n).padStart(2, "0");
export default function TimePicker({ value, onValueChange, onChange, accentColor, testID }: Props) {
  return createElement("input", {
    type: "time", "aria-label": "Time", "data-testid": testID ?? "routine-time",
    value: `${two(value.getHours())}:${two(value.getMinutes())}`,
    style: { font: "inherit", fontSize: 17, padding: "6px 8px", borderRadius: 10, border: "1px solid rgba(127,127,127,.4)", background: "transparent", color: "inherit", accentColor },
    onChange: (e: { target: { value: string } }) => {
      const [h, m] = e.target.value.split(":").map(Number);
      if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return;
      const d = new Date(value); d.setHours(h, m, 0, 0);
      onValueChange?.(e, d); onChange?.(e, d);
    },
  });
}
