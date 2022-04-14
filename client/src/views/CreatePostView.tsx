import {
  Button,
  Checkbox,
  CheckboxGroup,
  Divider,
  Flex,
  FormControl,
  FormErrorMessage,
  FormHelperText,
  FormLabel,
  Input,
  InputGroup,
  InputLeftAddon,
  InputRightAddon,
  Select,
  Stack,
  Textarea,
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
import DatePickerInput from "../components/DatePickerInput";
import * as Yup from "yup";
import { Formik } from "formik";
import { FiFileText, FiImage, FiLink } from "react-icons/fi";
import { ImgurDropzone } from "../components/ImgurDropzone";
import { DateTime } from "luxon";

type PostType = "text" | "link" | "image";
type PostMode = "standalone" | "content";

function getToday() {
  return DateTime.now()
    .set({ hour: 0, minute: 0, second: 0, millisecond: 0 })
    .toJSDate();
}

function getCurrentHour() {
  return DateTime.now().toJSDate().getHours();
}

function getCurrentMinute() {
  return DateTime.now().toJSDate().getMinutes();
}

function isToday(date: Date) {
  const today = getToday();
  return (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDay() === today.getDay()
  );
}

const StandalonePostSchema = Yup.object().shape({
  type: Yup.string().oneOf(["text", "link", "image"]),
  title: Yup.string()
    .trim()
    .min(5, "Post titles must be at least 5 characters long.")
    .max(300, "Post titles cannot be longer than 300 characters.")
    .required("Posts must have a title."),
  link: Yup.string()
    .trim()
    .when("type", {
      is: "link",
      then: (schema) =>
        schema
          .url("A valid URL is required for link posts.")
          .required("Link posts must specify a link."),
    }),
  imageLink: Yup.string().when("type", {
    is: "image",
    then: (schema) => schema.url().required(),
  }),
  subreddit: Yup.string()
    .trim()
    .min(3, "Subreddit names must be longer than 3 characters.")
    .max(61, "Subreddit names cannot be longer than 61 characters.")
    .required("Subreddit is required."),
  nsfw: Yup.boolean().required(),
  spoilers: Yup.boolean().required(),
  originalContent: Yup.boolean().required(),
  repliesToInbox: Yup.boolean().required(),
  account: Yup.string().required(),
  day: Yup.date()
    .min(getToday(), "Day must be today or in the future.")
    .required("A valid date is required."),
  hour: Yup.number()
    .required()
    .max(23)
    .when("day", {
      is: (value: Date | undefined) => value !== undefined && isToday(value),
      then: (schema) => schema.min(getCurrentHour()),
      otherwise: (schema) => schema.min(0),
    }),
  minute: Yup.number()
    .required()
    .when(["day", "hour"], {
      is: (day: Date | undefined, hour: number) =>
        day !== undefined && isToday(day) && hour === getCurrentHour(),
      then: (schema) => schema.min(getCurrentMinute() + 10),
    })
    .when(["day", "hour"], {
      is: (day: Date | undefined, hour: number) =>
        day !== undefined && isToday(day) && hour === getCurrentHour() + 1,
      then: (schema) => schema.min(getCurrentMinute() + 10 - 60),
    }),
  content: Yup.string()
    .trim()
    .when("type", {
      is: "text",
      then: (schema) =>
        schema
          .min(10, "Post content must be longer than 10 characters.")
          .required("Content posts must specify post content."),
    }),
});

interface StandalonePostState
  extends Yup.InferType<typeof StandalonePostSchema> {}

interface State {
  postMode: PostMode;
  isLoading: boolean;
}

const defaultState: State = {
  isLoading: false,
  postMode: "standalone",
};

const initialValues: StandalonePostState = {
  type: "link",
  title: "",
  link: "",
  imageLink: "",
  subreddit: "",
  nsfw: false,
  spoilers: false,
  originalContent: false,
  repliesToInbox: false,
  account: "",
  day: new Date(),
  hour: -1,
  minute: -1,
  content: "",
};

function CreatePostView() {
  const [state, dispatch] = useReducer(reducer, defaultState);
  const notificationInfo = useNotificationInfo();

  const navigate = useNavigate();

  return (
    <Flex direction="column" align="stretch" px={10}>
      <Formik
        initialValues={initialValues}
        validationSchema={StandalonePostSchema}
        onSubmit={async (values) => console.log(values)}
        validateOnMount={true}
      >
        {(formik) => (
          <>
            <Stack
              alignItems={{ base: "stretch", md: "flex-end" }}
              direction={{ base: "column", md: "row" }}
              justifyContent={"space-between"}
            >
              <HeadingGroup
                title="Create Post"
                description="Create a new standalone post."
              />
              <RadioButtonGroup
                id="type"
                defaultValue="link"
                size={"md"}
                {...formik.getFieldProps("type")}
                onChange={(updatedValue) =>
                  formik.setFieldValue("type", updatedValue, true)
                }
              >
                <RadioButton leftIcon={<FiFileText />} value="text">
                  Text
                </RadioButton>
                <RadioButton leftIcon={<FiLink />} value="link">
                  Link
                </RadioButton>
                <RadioButton leftIcon={<FiImage />} value="image">
                  Image
                </RadioButton>
              </RadioButtonGroup>
            </Stack>
            <Divider mt={4} mb={6}></Divider>
            <form onSubmit={formik.handleSubmit}>
              <Stack spacing={"4"} direction={"column"}>
                <FormControl
                  isInvalid={
                    formik.touched.title === true &&
                    formik.errors.title !== undefined
                  }
                >
                  <FormLabel htmlFor="title">Post Title</FormLabel>
                  <InputGroup>
                    <Input
                      id="title"
                      isRequired={true}
                      {...formik.getFieldProps("title")}
                    />
                    <InputRightAddon>
                      {formik.values.title.trim().length}/300
                    </InputRightAddon>
                  </InputGroup>
                  <FormErrorMessage>{formik.errors.title}</FormErrorMessage>
                </FormControl>
                <Flex display={showIf(formik.values.type, "text")}>
                  <FormControl
                    isInvalid={
                      formik.touched.content === true &&
                      formik.errors.content !== undefined
                    }
                  >
                    <FormLabel htmlFor="content">Post Content</FormLabel>
                    <Textarea
                      id="content"
                      backgroundColor={"bg-surface"}
                      {...formik.getFieldProps("content")}
                    ></Textarea>
                    <FormErrorMessage>{formik.errors.content}</FormErrorMessage>
                  </FormControl>
                </Flex>
                <Flex display={showIf(formik.values.type, "link")}>
                  <FormControl
                    isInvalid={
                      formik.touched.link === true &&
                      formik.errors.link !== undefined
                    }
                  >
                    <FormLabel htmlFor="link">Post Link</FormLabel>
                    <InputGroup>
                      <Input
                        id="link"
                        isRequired={true}
                        {...formik.getFieldProps("link")}
                      />
                    </InputGroup>
                    <FormErrorMessage>{formik.errors.link}</FormErrorMessage>
                  </FormControl>
                </Flex>
                <Flex
                  direction={"column"}
                  display={showIf(formik.values.type, "image")}
                >
                  <FormControl>
                    <FormLabel htmlFor="link">Image Upload</FormLabel>
                    <ImgurDropzone
                      onUploadComplete={(link) => {
                        console.log(link);
                        formik.setFieldValue("imageLink", link, true);
                        console.log(formik.values);
                      }}
                      onUploadFailure={() =>
                        alert("Upload failed. Try again later.")
                      }
                      onClear={() =>
                        formik.setFieldValue("imageLink", "", true)
                      }
                    />
                    <FormHelperText>
                      Images are uploaded anonymously to imgur.
                    </FormHelperText>
                  </FormControl>
                </Flex>
                <FormControl>
                  <FormLabel htmlFor="account">Reddit Account to Use</FormLabel>
                  <RedditAccountSelect
                    onChangeCallback={(account) =>
                      formik.setFieldValue("account", account, true)
                    }
                    {...formik.getFieldProps("account")}
                    id="account"
                    placeholder="Select Reddit account"
                    backgroundColor={"bg-surface"}
                    isInvalid={
                      formik.touched.account &&
                      formik.errors.account !== undefined
                    }
                  />
                </FormControl>
                <FormControl
                  isInvalid={
                    formik.touched.subreddit === true &&
                    formik.errors.subreddit !== undefined
                  }
                >
                  <FormLabel htmlFor="subreddit">Subreddit</FormLabel>
                  <InputGroup>
                    <InputLeftAddon>r/</InputLeftAddon>
                    <Input
                      id="subreddit"
                      isRequired={true}
                      {...formik.getFieldProps("subreddit")}
                    />
                  </InputGroup>
                  <FormErrorMessage>{formik.errors.subreddit}</FormErrorMessage>
                </FormControl>
                <Stack
                  direction={{ base: "column", md: "row" }}
                  spacing={{ base: "4", md: "8" }}
                >
                  <FormControl
                    isInvalid={
                      formik.touched.day === true &&
                      formik.errors.day !== undefined
                    }
                  >
                    <FormLabel>Post Date</FormLabel>
                    {/* <Stack dir="row"> */}
                    <DatePickerInput
                      id="day"
                      onDateChange={(day) => {
                        formik.setFieldValue("day", day, true);
                        formik.setFieldTouched("day", true, false);
                      }}
                      value={formik.values.day}
                    />
                    {/* <IconButton aria-label="Magic scheduler" icon={<FaMagic/>}></IconButton>
                    </Stack> */}
                    <FormErrorMessage>{formik.errors.day}</FormErrorMessage>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Time</FormLabel>
                    <Stack direction={"row"}>
                      <Select
                        placeholder="Hour"
                        {...formik.getFieldProps("hour")}
                        backgroundColor={"bg-surface"}
                        isInvalid={
                          formik.touched.hour &&
                          formik.errors.hour !== undefined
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
                      <Select
                        {...formik.getFieldProps("minute")}
                        placeholder="Minute"
                        backgroundColor={"bg-surface"}
                        isInvalid={
                          formik.touched.minute &&
                          formik.errors.minute !== undefined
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
                    </Stack>
                    <FormHelperText>
                      Using timezone{" "}
                      {Intl.DateTimeFormat().resolvedOptions().timeZone}
                    </FormHelperText>
                    <FormErrorMessage>
                      {formik.errors.hour ?? formik.errors.minute}
                    </FormErrorMessage>
                  </FormControl>
                </Stack>
                <Flex direction={"column"}>
                  <FormControl>
                    <FormLabel>Post Options</FormLabel>
                    <CheckboxGroup>
                      <Stack
                        borderWidth="1px"
                        backgroundColor="bg-surface"
                        padding={4}
                        spacing={"5"}
                        borderRadius="lg"
                        direction={{ base: "row" }}
                      >
                        <Stack
                          spacing={"5"}
                          direction={{ base: "column", md: "row" }}
                        >
                          <Checkbox
                            size={"md"}
                            isChecked={formik.values.nsfw}
                            onChange={(event) =>
                              formik.setFieldValue("nsfw", event.target.checked)
                            }
                          >
                            NSFW
                          </Checkbox>
                          <Checkbox
                            size={"md"}
                            isChecked={formik.values.spoilers}
                            onChange={(event) =>
                              formik.setFieldValue(
                                "spoilers",
                                event.target.checked
                              )
                            }
                          >
                            Spoilers
                          </Checkbox>
                        </Stack>
                        <Stack
                          spacing={"5"}
                          direction={{ base: "column", md: "row" }}
                        >
                          <Checkbox
                            size={"md"}
                            isChecked={formik.values.originalContent}
                            onChange={(event) =>
                              formik.setFieldValue(
                                "originalContent",
                                event.target.checked
                              )
                            }
                          >
                            OC
                          </Checkbox>
                          <Checkbox
                            size={"md"}
                            isChecked={formik.values.repliesToInbox}
                            onChange={(event) =>
                              formik.setFieldValue(
                                "repliesToInbox",
                                event.target.checked
                              )
                            }
                          >
                            Send Replies to Inbox
                          </Checkbox>
                        </Stack>
                      </Stack>
                    </CheckboxGroup>
                  </FormControl>
                </Flex>
                <Flex display={showIf<PostMode>(state.postMode, "content")}>
                  <FormControl>
                    <FormLabel htmlFor="country">
                      Reddit Account to Use
                    </FormLabel>
                    <Select
                      id="country"
                      placeholder="Select Reddit account (optional)"
                    >
                      <option>u/chasegarner</option>
                      <option>u/another_one</option>
                    </Select>
                  </FormControl>
                </Flex>
                <Stack pt={4} direction={{ base: "column", md: "row-reverse" }}>
                  <Button
                    isDisabled={!formik.isValid}
                    colorScheme={"blue"}
                    isLoading={state.isLoading}
                    onClick={async (_event) => {
                      const success = await submitForm(
                        formik.values,
                        dispatch,
                        notificationInfo.dispatch
                      );
                      if (success) {
                        navigate("/scheduled-posts", { replace: true });
                      }
                    }}
                  >
                    {state.postMode === "content"
                      ? "Save Content"
                      : "Schedule Post"}
                  </Button>
                  <Button
                    isDisabled={!formik.isValid}
                    colorScheme={"gray"}
                    isLoading={state.isLoading}
                    onClick={async (_event) => {
                      const success = await submitForm(
                        formik.values,
                        dispatch,
                        notificationInfo.dispatch
                      );
                      if (success) {
                        formik.resetForm();
                      }
                    }}
                  >
                    {state.postMode === "content"
                      ? "Save Content + Create New"
                      : "Schedule + Create New"}
                  </Button>
                  <Button
                    onClick={() =>
                      alert(JSON.stringify(formik.values, undefined, 2))
                    }
                  >
                    Values
                  </Button>
                </Stack>
              </Stack>
            </form>
          </>
        )}
      </Formik>
    </Flex>
  );
}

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
interface DateChangeAction {
  type: "date";
  updatedDate: Date;
}

type Action =
  | SuccessAction
  | FailureAction
  | LoadingAction
  | CloseMenuAction
  | DateChangeAction;

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "success":
      return {
        ...state,
        isLoading: false,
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
  state: StandalonePostState,
  dispatch: Dispatch<Action>,
  notificationDispatch: ReturnType<typeof useNotificationInfo>["dispatch"]
) {
  let response: Response;
  const payload = buildPayload(state);
  dispatch({ type: "loading" });
  try {
    response = await runPostRequest(
      `https://api.${SERVICE_URL}/v1/reddit/posts`,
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

function buildPayload(state: StandalonePostState) {
  const payload: any = {
    title: state.title,
  };

  switch (state.type) {
    case "link":
      payload["link"] = state.link;
      break;
    case "image":
      payload["link"] = state.imageLink;
    case "text":
      payload["content"] = state.content;
      break;
  }

  payload["subreddit"] = state.subreddit;
  payload["nsfw"] = state.nsfw;
  payload["spoilers"] = state.spoilers;
  payload["original_content"] = state.originalContent;
  payload["send_replies_to_inbox"] = state.repliesToInbox;

  return {
    account: state.account,
    scheduled_date: makeDateFromData(state.day, state.hour, state.minute),
    content: payload,
  };
}

function makeDateFromData(day: Date, hour: number, minute: number) {
  day.setHours(hour, minute);
  const dateString = day.toISOString();
  return dateString.replace(/\.\d{3}/, "");
}

export default CreatePostView;
