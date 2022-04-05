import {
  Button,
  Checkbox,
  CheckboxGroup,
  Divider,
  Flex,
  FormControl,
  FormHelperText,
  FormLabel,
  HStack,
  Input,
  InputGroup,
  InputLeftAddon,
  InputRightAddon,
  Select,
  Stack,
} from "@chakra-ui/react";
import React, { Dispatch, useReducer } from "react";
import { useNavigate } from "react-router-dom";
import { Response } from "superagent";
import "react-day-picker/dist/style.css";
import { runPostRequest } from "../utils";
import {
  NotificationType,
  useNotificationInfo,
} from "../context/NotificationContext";
import { HeadingGroup } from "./UserSettings/HeadingGroup";
import { RedditAccountSelect } from "../components/RedditSelect";
import { RadioButton, RadioButtonGroup } from "../components/RadioButtonGroup";
import { Dropzone } from "../components/DropZone";
import DatePickerInput from "../components/DatePickerInput";

type PostType = "text" | "link" | "image";
type PostMode = "standalone" | "content";

function CreatePostView() {
  const [state, dispatch] = useReducer(reducer, defaultState);
  const notificationInfo = useNotificationInfo();

  const titleIsInvalid = state.postTitle.length > 300;

  const navigate = useNavigate();

  return (
    <Flex direction="column" align="stretch" px={10}>
      <HStack justifyContent={"space-between"}>
        <HeadingGroup
          title="Create Post"
          description="Create a new standalone post."
        />
        <RadioButtonGroup
          defaultValue="link"
          size={"md"}
          onChange={(updatedValue) =>
            dispatch({
              type: "input",
              propertyName: "postType",
              updatedProperty: updatedValue,
            })
          }
        >
          <RadioButton value="text">Text</RadioButton>
          <RadioButton value="link">Link</RadioButton>
          <RadioButton value="image">Image</RadioButton>
        </RadioButtonGroup>
      </HStack>
      {/* <Heading isTruncated={true}>Create Post</Heading>
      <Text mb={4}>{"Let's do some text"}</Text> */}
      <Divider mt={4} mb={6}></Divider>
      {/* <Flex mb={8} direction={"row"}>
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
      </Flex> */}
      <Stack spacing={"4"} direction={"column"}>
        <FormControl isInvalid={titleIsInvalid}>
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
            <InputRightAddon>{state.postTitle.length}/300</InputRightAddon>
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
        <Flex
          direction={"column"}
          display={showIf<PostType>(state.postType, "image")}
        >
          <FormControl>
            <FormLabel htmlFor="link">Image Upload</FormLabel>
            <Dropzone></Dropzone>
            <FormHelperText>Images are uploaded to imgur.</FormHelperText>
          </FormControl>
        </Flex>
        {/* <Flex
        direction={"column"}
        display={showIf<PostMode>(state.postMode, "standalone")}
      > */}
        <FormControl>
          <FormLabel htmlFor="account">Reddit Account to Use</FormLabel>
          <RedditAccountSelect
            onChangeCallback={(account) =>
              dispatch({
                type: "input",
                propertyName: "account",
                updatedProperty: account,
              })
            }
            id="account"
            placeholder="Select Reddit account"
            backgroundColor={"bg-surface"}
          />
        </FormControl>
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
        <Stack
          direction={{ base: "column", md: "row" }}
          spacing={{ base: "4", md: "8" }}
        >
          <FormControl>
            <FormLabel>Date</FormLabel>
            <DatePickerInput
              onDateChange={(day) =>
                dispatch({ type: "date", updatedDate: day })
              }
            />
          </FormControl>
          <FormControl>
            <FormLabel>Time</FormLabel>
            <Stack direction={"row"}>
              <Select
                onChange={(hour) =>
                  dispatch({
                    type: "input",
                    propertyName: "hour",
                    updatedProperty: hour.target.value,
                  })
                }
                placeholder="Select Hour"
                backgroundColor={"bg-surface"}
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
                backgroundColor={"bg-surface"}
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
            </Stack>
            <FormHelperText>
              Using timezone {Intl.DateTimeFormat().resolvedOptions().timeZone}
            </FormHelperText>
          </FormControl>
        </Stack>
        <Flex direction={"column"}>
          <FormControl>
            <FormLabel>Post Options</FormLabel>
            <CheckboxGroup>
              <Stack spacing={"5"} direction={"row"}>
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
                    dispatch({
                      type: "toggle",
                      propertyName: "originalContent",
                    })
                  }
                  value="oc"
                >
                  OC
                </Checkbox>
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
              </Stack>
            </CheckboxGroup>
          </FormControl>
        </Flex>
        {/* </Flex> */}
        <Flex display={showIf<PostMode>(state.postMode, "content")}>
          <FormControl>
            <FormLabel htmlFor="country">Reddit Account to Use</FormLabel>
            <Select id="country" placeholder="Select Reddit account (optional)">
              <option>u/chasegarner</option>
              <option>u/another_one</option>
            </Select>
          </FormControl>
        </Flex>
        <Stack direction={{ base: "column", md: "row-reverse" }}>
          <Button
            colorScheme={"blue"}
            isLoading={state.isLoading}
            onClick={async (_event) => {
              const success = await submitForm(
                state,
                dispatch,
                notificationInfo.dispatch
              );
              if (success) {
                navigate("/scheduled-posts", { replace: true });
              }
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
        </Stack>
      </Stack>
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
  postType: "link",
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
  let response: Response;
  const payload = buildPayload(state);
  dispatch({ type: "loading" });
  try {
    response = await runPostRequest(
      "https://api.of-tools-beta.xyz/v1/reddit/posts",
      payload
    );
  } catch (error) {
    let errorReason: string;
    if (error instanceof Error) {
      errorReason = error.message;
    } else if (typeof error === "string") {
      errorReason = error;
    } else {
      errorReason = "An error occurred";
    }
    dispatchError(errorReason, dispatch, notificationDispatch);
    return false;
  }
  if (response.statusCode == 200) {
    dispatch({ type: "success", response });
    notificationDispatch({
      type: "push",
      notification: {
        title: "Post Scheduled",
        description: "The operation completed successfully.",
        type: NotificationType.Informational,
        hasClose: true,
      },
    });
    return true;
  } else {
    dispatchError(
      JSON.stringify(response.body),
      dispatch,
      notificationDispatch
    );
    return false;
  }
}

function dispatchError(
  errorReason: string,
  dispatch: Dispatch<Action>,
  notificationDispatch: ReturnType<typeof useNotificationInfo>["dispatch"]
) {
  console.log("Failed");
  dispatch({ type: "failure", errorReason });
  notificationDispatch({
    type: "push",
    notification: {
      title: "Oops",
      description: errorReason,
      type: NotificationType.Error,
      hasClose: true,
    },
  });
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
