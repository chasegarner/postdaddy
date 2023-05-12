import { Select, Stack, StackProps } from "@chakra-ui/react";
import React from "react";
import { RadioButton, RadioButtonGroup } from "./RadioButtonGroup";

type Hour =
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18
  | 19
  | 20
  | 21
  | 22
  | 23;
export type Minute = 0 | 5 | 10 | 15 | 20 | 25 | 30 | 35 | 40 | 45 | 50 | 55;

interface TimeSelectProps extends Omit<StackProps, "direction" | "dir"> {
  hour?: number;
  minute?: Minute;
  twentyFourHour: boolean;
  onTimeChange: (hour?: number, minute?: number) => void;
}

type Period = "am" | "pm";

export function TimeSelect(props: TimeSelectProps) {
  const { hour, minute, twentyFourHour, onTimeChange, ...stackProps } = props;
  const [selectedPeriod, setSelectedPeriod] = React.useState<Period>(
    hour !== undefined ? (hour > 11 ? "pm" : "am") : "am"
  );

  React.useEffect(() => {
    if (hour === undefined && minute === undefined) {
      setSelectedPeriod("am");
      return;
    }
    if (hour === undefined) {
      return;
    }
    setSelectedPeriod(hour > 11 ? "pm" : "am");
  }, [hour, minute]);

  return (
    <Stack {...stackProps} direction={"row"}>
      {twentyFourHour && (
        <Select
          value={hour ?? ""}
          placeholder="Hour"
          backgroundColor={"bg-surface"}
          onChange={(newHour) =>
            onTimeChange(Number(newHour.target.value), minute)
          }
        >
          <option>0</option>
          <option>1</option>
          <option>2</option>
          <option>3</option>
          <option>4</option>
          <option>5</option>
          <option>6</option>
          <option>7</option>
          <option>8</option>
          <option>9</option>
          <option>10</option>
          <option>11</option>
          <option>12</option>
          <option>13</option>
          <option>14</option>
          <option>15</option>
          <option>16</option>
          <option>17</option>
          <option>18</option>
          <option>19</option>
          <option>20</option>
          <option>21</option>
          <option>22</option>
          <option>23</option>
        </Select>
      )}
      {!twentyFourHour && (
        <Select
          value={hour ? convert24HourTo12(hour) : ""}
          placeholder="Hour"
          backgroundColor={"bg-surface"}
          onChange={(event) => {
            const newHour = event.target.value;
            onTimeChange(
              newHour === ""
                ? undefined
                : convert12HourTo24(parseInt(newHour), selectedPeriod),
              minute
            );
            if (selectedPeriod === undefined) {
              setSelectedPeriod("am");
            }
          }}
        >
          <option>1</option>
          <option>2</option>
          <option>3</option>
          <option>4</option>
          <option>5</option>
          <option>6</option>
          <option>7</option>
          <option>8</option>
          <option>9</option>
          <option>10</option>
          <option>11</option>
          <option>12</option>
        </Select>
      )}
      <Select
        value={getMinuteValue(minute)}
        placeholder="Minute"
        backgroundColor={"bg-surface"}
        onChange={(newMinute) =>
          onTimeChange(
            hour,
            newMinute.target.value === ""
              ? undefined
              : parseInt(newMinute.target.value)
          )
        }
      >
        <option>00</option>
        <option>05</option>
        <option>10</option>
        <option>15</option>
        <option>20</option>
        <option>25</option>
        <option>30</option>
        <option>35</option>
        <option>40</option>
        <option>45</option>
        <option>50</option>
        <option>55</option>
      </Select>
      {!twentyFourHour && (
        <RadioButtonGroup
          value={selectedPeriod}
          id="type"
          defaultValue="link"
          size={"md"}
          onChange={(type) => {
            const newHour = recomputeAmPm(type, hour);
            setSelectedPeriod(type);
            return onTimeChange(newHour, minute);
          }}
        >
          <RadioButton value="am">AM</RadioButton>
          <RadioButton value="pm">PM</RadioButton>
        </RadioButtonGroup>
      )}
    </Stack>
  );
}

function recomputeAmPm(newType: "am" | "pm", previousHour?: number) {
  if (previousHour === undefined) {
    return previousHour;
  }
  if (newType === "am") {
    return previousHour - 12;
  }
  return previousHour + 12;
}

function getMinuteValue(minute?: number) {
  if (minute === undefined) {
    return "";
  }
  if (minute === 5) {
    return "05";
  } else if (minute === 0) {
    return "00";
  }
  return minute;
}

function convert24HourTo12(tfTime: number) {
  if (tfTime === 0) {
    return 12;
  } else if (tfTime >= 1 && tfTime <= 12) {
    return tfTime;
  } else {
    return tfTime - 12;
  }
}

function convert12HourTo24(
  newTime: number | undefined,
  selectedPeriod: Period | undefined
) {
  if (newTime === undefined) {
    return undefined;
  }
  if (selectedPeriod === undefined || selectedPeriod === "am") {
    if (newTime === 12) {
      return 0;
    } else {
      return newTime;
    }
  } else {
    if (newTime === 12) {
      return 12;
    } else {
      return newTime + 12;
    }
  }
}
