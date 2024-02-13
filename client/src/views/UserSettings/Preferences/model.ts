import { ApplicationContext } from "../../../api/context";

interface BaseSetting<Model> {
  displayName: string;
  internalName: keyof Model;
  description: string;
  type: string;
}

interface SwitchSetting<Model> extends BaseSetting<Model> {
  type: "switch";
  defaultValue: boolean;
  stateAccessor?: (
    state: ApplicationContext,
    internalName: string,
  ) => boolean | undefined;
  beta?: boolean;
  onChange?: () => void;
}

interface SelectSetting<Model> extends BaseSetting<Model> {
  type: "select";
  defaultValue: string | undefined;
  options: { label: string; value: string | undefined }[];
  stateAccessor?: (
    state: ApplicationContext,
    internalName: string,
  ) => string | undefined;
  beta?: boolean;
  onChange?: () => void;
}

export type Setting<Model> = SwitchSetting<Model> | SelectSetting<Model>;

interface TempValue<T> {
  loading: boolean;
  updatedValue: T | undefined;
}

export type State<Model, T> = Record<keyof Model, TempValue<T>>;

interface BaseAction<Model, _T> {
  setting: keyof Model;
}

interface SubmitAction<Model, T> extends BaseAction<Model, T> {
  type: "submit";
  newValue: T;
}

interface CompletedAction<Model, T> extends BaseAction<Model, T> {
  type: "completed";
}

type Action<Model, T> = SubmitAction<Model, T> | CompletedAction<Model, T>;

export function getLoadStateReducer<Model, T>() {
  return function loadStateReducer(
    state: State<Model, T>,
    action: Action<Model, T>,
  ): State<Model, T> {
    switch (action.type) {
      case "submit": {
        return {
          ...state,
          [action.setting]: {
            loading: true,
            updatedValue: action.newValue,
          },
        };
      }
      case "completed": {
        return {
          ...state,
          [action.setting]: {
            loading: false,
            updatedValue: undefined,
          },
        };
      }
      default: {
        throw new Error(`Unhandled action type: ${action}`);
      }
    }
  };
}
