import {
  Button,
  Checkbox,
  CheckboxGroup,
  Divider,
  Flex,
  FormControl,
  FormHelperText,
  FormLabel,
  Heading,
  HStack,
  Input,
  InputGroup,
  InputLeftAddon,
  InputRightAddon,
  Radio,
  RadioGroup,
  Select,
  Stack,
  Text,
} from "@chakra-ui/react";
import React, { Dispatch, useReducer } from "react";
import { Response } from "superagent";
import Banner from "../components/Banner";
import DayPickerInput from "react-day-picker/DayPickerInput";
import "react-day-picker/lib/style.css";
import { runPostRequest } from "../utils";
import {
  NotificationType,
  useNotificationInfo,
} from "../context/NotificationContext";
import { HeadingGroup } from "./UserSettings/HeadingGroup";

type PostType = "text" | "link" | "image";
type PostMode = "standalone" | "content";

function CreatePostView() {
  const [state, dispatch] = useReducer(reducer, defaultState);
  const notificationInfo = useNotificationInfo();

  return (
    <Flex direction="column" align="stretch" px={10}>
      <HeadingGroup
        title="Create Post"
        description="Create a new standalone post."
      />
      {/* <Heading isTruncated={true}>Create Post</Heading>
      <Text mb={4}>{"Let's do some text"}</Text> */}
      <Divider mt={4} mb={6}></Divider>
      <Flex mb={8} direction={"row"}>
        <FormControl as="fieldset" isRequired={true}>
          <FormLabel as="legend">Post Type</FormLabel>
          <RadioGroup
            defaultValue="text"
            onChange={(updatedValue) =>
              dispatch({
                type: "input",
                propertyName: "postType",
                updatedProperty: updatedValue,
              })
            }
          >
            <HStack spacing="24px">
              <Radio value="text">Text</Radio>
              <Radio value="link">Link</Radio>
              <Radio isDisabled={true} value="image">
                Image
              </Radio>
            </HStack>
          </RadioGroup>
          <FormHelperText>For info, see this?</FormHelperText>
        </FormControl>
        <FormControl as="fieldset" isRequired={true}>
          <FormLabel as="legend">Post Mode</FormLabel>
          <RadioGroup
            defaultValue="standalone"
            onChange={(updatedValue) =>
              dispatch({
                type: "input",
                propertyName: "postMode",
                updatedProperty: updatedValue,
              })
            }
          >
            <HStack spacing="24px">
              <Radio isDisabled={true} value="content">
                Content (Reusable Post)
              </Radio>
              <Radio value="standalone">Standalone (One-Time Post)</Radio>
            </HStack>
          </RadioGroup>
          <FormHelperText>For info, see this?</FormHelperText>
        </FormControl>
      </Flex>
      <FormControl>
        <FormLabel htmlFor="title">Post Title</FormLabel>
        <InputGroup>
          <Input
            id="title"
            isRequired={true}
            value={state.postTitle}
            onChange={(updatedValue) =>
              dispatch({
                type: "input",
                propertyName: "postTitle",
                updatedProperty: updatedValue.target.value,
              })
            }
          />
          <InputRightAddon>0/300</InputRightAddon>
        </InputGroup>
      </FormControl>
      <Flex display={showIf<PostType>(state.postType, "text")}>
        this is the text content
      </Flex>
      <Flex display={showIf<PostType>(state.postType, "link")}>
        <FormControl>
          <FormLabel htmlFor="link">Post Link</FormLabel>
          <InputGroup>
            <Input
              value={state.postLink}
              id="link"
              isRequired={true}
              onChange={(updatedValue) =>
                dispatch({
                  type: "input",
                  propertyName: "postLink",
                  updatedProperty: updatedValue.target.value,
                })
              }
            />
          </InputGroup>
        </FormControl>
      </Flex>
      <Flex display={showIf<PostType>(state.postType, "image")}>
        this is the image content
      </Flex>
      <Flex
        direction={"column"}
        display={showIf<PostMode>(state.postMode, "standalone")}
      >
        <FormControl>
          <FormLabel htmlFor="account">Reddit Account to Use</FormLabel>
          <Select
            onChange={(updatedAccount) =>
              dispatch({
                type: "input",
                propertyName: "account",
                updatedProperty: updatedAccount.currentTarget.value,
              })
            }
            id="account"
            placeholder="Select Reddit account"
          >
            <option>chasegarner</option>
            <option>another_one</option>
          </Select>
        </FormControl>
        <HStack>
          <FormControl>
            <FormLabel>Date</FormLabel>
            <DayPickerInput
              onDayChange={(day) =>
                dispatch({ type: "date", updatedDate: day })
              }
            />
          </FormControl>
          <FormControl>
            <FormLabel>Time</FormLabel>
            <Select
              onChange={(hour) =>
                dispatch({
                  type: "input",
                  propertyName: "hour",
                  updatedProperty: hour.target.value,
                })
              }
              placeholder="Select Hour"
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
            <Select
              onChange={(update) =>
                dispatch({
                  type: "input",
                  propertyName: "minute",
                  updatedProperty: update.target.value,
                })
              }
              placeholder="Select Minute"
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
          </FormControl>
        </HStack>
        <FormControl>
          <FormLabel htmlFor="subreddit">Subreddit</FormLabel>
          <InputGroup>
            <InputLeftAddon>r/</InputLeftAddon>
            <Input
              id="subreddit"
              isRequired={true}
              onChange={(updatedValue) =>
                dispatch({
                  type: "input",
                  propertyName: "subreddit",
                  updatedProperty: updatedValue.target.value,
                })
              }
            />
          </InputGroup>
        </FormControl>
        <Flex direction={"column"}>
          <CheckboxGroup>
            <Stack spacing={[1, 5]} direction={["column", "row"]}>
              <Checkbox
                size={"lg"}
                isChecked={state.nsfw}
                onChange={() =>
                  dispatch({ type: "toggle", propertyName: "nsfw" })
                }
                value="nsfw"
              >
                NSFW
              </Checkbox>
              <Checkbox
                size={"lg"}
                isChecked={state.spoilers}
                onChange={() =>
                  dispatch({ type: "toggle", propertyName: "spoilers" })
                }
                value="spoliers"
              >
                Spoilers
              </Checkbox>
              <Checkbox
                size={"lg"}
                isChecked={state.originalContent}
                onChange={() =>
                  dispatch({ type: "toggle", propertyName: "originalContent" })
                }
                value="oc"
              >
                OC
              </Checkbox>
            </Stack>
          </CheckboxGroup>
          <CheckboxGroup>
            <Checkbox
              size={"lg"}
              isChecked={state.repliesToInbox}
              onChange={() =>
                dispatch({ type: "toggle", propertyName: "repliesToInbox" })
              }
              value="repliesToInbox"
            >
              Send Replies to Inbox
            </Checkbox>
          </CheckboxGroup>
        </Flex>
      </Flex>
      <Flex display={showIf<PostMode>(state.postMode, "content")}>
        <FormControl>
          <FormLabel htmlFor="country">Reddit Account to Use</FormLabel>
          <Select id="country" placeholder="Select Reddit account (optional)">
            <option>u/chasegarner</option>
            <option>u/another_one</option>
          </Select>
        </FormControl>
      </Flex>
      <Button
        colorScheme={"blue"}
        isLoading={state.isLoading}
        onClick={(_event) => {
          submitForm(state, dispatch, notificationInfo.dispatch);
        }}
      >
        {state.postMode === "content" ? "Save Content" : "Schedule Post"}
      </Button>
      <Button
        colorScheme={"green"}
        isLoading={state.isLoading}
        onClick={(_event) => {
          submitForm(state, dispatch, notificationInfo.dispatch);
        }}
      >
        {state.postMode === "content"
          ? "Save Content + Create New"
          : "Schedule Post + Create New"}
      </Button>
    </Flex>
  );
}

interface State {
  postMode: PostMode;
  postType: PostType;
  postTitle: string;
  postLink: string;
  isLoading: boolean;
  subreddit: string;
  nsfw: boolean;
  spoilers: boolean;
  originalContent: boolean;
  repliesToInbox: boolean;
  account: string;
  hour: string;
  minute: string;
  day: Date;
}

const defaultState: State = {
  isLoading: false,
  postMode: "standalone",
  postType: "text",
  postTitle: "",
  postLink: "",
  subreddit: "",
  nsfw: false,
  spoilers: false,
  originalContent: false,
  repliesToInbox: false,
  account: "",
  day: new Date(),
  hour: "",
  minute: "",
};

interface SuccessAction {
  type: "success";
  response: Response;
}
interface FailureAction {
  type: "failure";
  errorReason: string;
}
interface LoadingAction {
  type: "loading";
}
interface CloseMenuAction {
  type: "close";
}
interface InputChangeAction {
  type: "input";
  propertyName: keyof State;
  updatedProperty: string;
}
interface DateChangeAction {
  type: "date";
  updatedDate: Date;
}
interface ToggleBooleanAction {
  type: "toggle";
  propertyName: keyof State;
}

type Action =
  | SuccessAction
  | FailureAction
  | LoadingAction
  | CloseMenuAction
  | InputChangeAction
  | ToggleBooleanAction
  | DateChangeAction;

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "input":
      return { ...state, [action.propertyName]: action.updatedProperty };
    case "toggle":
      return { ...state, [action.propertyName]: ![action.propertyName] };
    case "date":
      return { ...state, day: action.updatedDate };
    case "success":
      return {
        ...state,
        isLoading: false,
        postTitle: "",
        postLink: "",
        nsfw: false,
        spoilers: false,
        originalContent: false,
      };
    case "failure":
      return {
        ...state,
        isLoading: false,
      };
    case "loading":
      return { ...state, isLoading: true };
    default:
      return { ...state };
  }
}

function showIf<T>(state: T, value: T) {
  return state === value ? "flex" : "none";
}

async function submitForm(
  state: State,
  dispatch: Dispatch<Action>,
  notificationDispatch: ReturnType<typeof useNotificationInfo>["dispatch"]
) {
  const payload = buildPayload(state);
  dispatch({ type: "loading" });
  try {
    const r = await runPostRequest(
      "https://api.of-tools-beta.xyz/v1/reddit/posts",
      payload
    );
    dispatch({ type: "success", response: r });
    notificationDispatch({
      type: "push",
      notification: {
        title: "Post Scheduled",
        description: "The operation completed successfully.",
        type: NotificationType.Informational,
        hasClose: true,
      },
    });
  } catch (error) {
    let errorReason: string;
    if (error instanceof Error) {
      errorReason = error.message;
    } else if (typeof error === "string") {
      errorReason = error;
    } else {
      errorReason = "An error occurred";
    }
    console.log("Failed");
    dispatch({ type: "failure", errorReason });
    notificationDispatch({
      type: "push",
      notification: {
        title: "Oops",
        description: "...",
        type: NotificationType.Error,
        hasClose: true,
      },
    });
  }
}

function buildPayload(state: State) {
  const payload: any = {
    title: state.postTitle,
  };

  switch (state.postType) {
    case "link":
    case "image":
      payload["link"] = state.postLink;
      break;
    case "text":
      break;
  }

  if (state.postMode === "standalone") {
    payload["subreddit"] = state.subreddit;
    payload["nsfw"] = state.nsfw;
    payload["spoilers"] = state.spoilers;
    payload["original_content"] = state.originalContent;
    payload["send_replies_to_inbox"] = state.repliesToInbox;
  }

  // "as": getTeamContext() ?? null
  return {
    account: state.account,
    scheduled_date: makeDateFromData(state.day, state.hour, state.minute),
    content: payload,
  };
}

function makeDateFromData(day: Date, hour: string, minute: string) {
  console.log(day);
  day.setHours(Number.parseInt(hour), Number.parseInt(minute));
  const dateString = day.toISOString();
  console.log(dateString);
  return dateString.replace(/\.\d{3}/, "");
}

export default CreatePostView;
