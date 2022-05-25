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
  InputRightElement,
  NumberDecrementStepper,
  NumberIncrementStepper,
  NumberInput,
  NumberInputField,
  NumberInputStepper,
  Select,
  Spinner,
  Stack,
  Switch,
  Textarea,
} from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import "react-day-picker/dist/style.css";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { RedditAccountSelect } from "../../components/RedditSelect";
import {
  RadioButton,
  RadioButtonGroup,
} from "../../components/RadioButtonGroup";
import DatePickerInput from "../../components/DatePickerInput";
import { Formik } from "formik";
import { FiFileText, FiImage, FiLink } from "react-icons/fi";
import { ImgurDropzone } from "../../components/ImgurDropzone";
import { TimeSelect } from "../../components/TimeSelect";
import { useUserInfo } from "../../context/UserInfoContext";
import {
  createStandalonePostSchema,
  CreateStandalonePostSchema,
} from "../../model/standalone";
import * as Yup from "yup";
import { Paths } from "../../routes";
import { Banner } from "../../components/Banner";
import { nowWithTimezoneOffset } from "../../utilities/date";
import { runGetRequest } from "../../utils";
import {
  RedditPostValidationRules,
  SubredditAccessError,
} from "../../model/validation";
import { TagCheckbox } from "../../components/TagCheckbox";

type PostType = "text" | "link" | "image";

interface StandalonePostFormProps<T extends CreateStandalonePostSchema> {
  initialValues: Yup.InferType<T>;
  title: string;
  description?: string;
  actionName: string;
  showSecondaryButton: boolean;
  showCancelButton: boolean;
  showPostType: boolean;
  onSubmit: (
    state: Yup.InferType<T>,
    rules: RedditPostValidationRules
  ) => Promise<boolean>;
  onSubmitLocation: Paths;
}

// TODO: Shallow comparison on difference between initialValues and current values
// to disable submit button.

function StandalonePostForm<T extends CreateStandalonePostSchema>(
  props: StandalonePostFormProps<T>
) {
  const userInfo = useUserInfo();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = React.useState(false);
  const [validationRules, setValidationRules] = React.useState<
    RedditPostValidationRules | undefined
  >(undefined);
  const [subredditError, setSubredditError] = React.useState<
    SubredditAccessError | undefined
  >(undefined);
  const [subredditLoading, setSubredditLoading] = React.useState(false);

  const [lastSubreddit, setLastSubreddit] = React.useState("");

  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;

  const fromDate = nowWithTimezoneOffset(timezone);
  const toDate = fromDate.plus({ year: 5 });

  // TODO: Bug, edit form doesn't work since validationrules isn't defined on statup
  // React.useEffect(() => {
  //   props.initialValues
  //   onContextChange(props.initialValues.account, props.initialValues.subreddit)
  // })

  async function onContextChange(
    account: string,
    subreddit: string,
    formik: any
  ) {
    if (subreddit.trim() === "" || subreddit.trim().length < 3) {
      setValidationRules(undefined);
      return;
    }

    setSubredditLoading(true);
    const response = await runGetRequest(
      `https://api.${SERVICE_URL}/v1/reddit/subreddit/rules`,
      {
        account,
        subreddit,
      }
    );
    setLastSubreddit(subreddit);
    setSubredditLoading(false);

    if (response.status === 200) {
      if (response.body["reason"]) {
        setValidationRules(undefined);
        setSubredditError(response.body);
      } else {
        const newRules: RedditPostValidationRules = response.body;
        setValidationRules(newRules);
        setSubredditError(undefined);
        updateFormWithNewRules(newRules, formik);
      }
    } else {
      setValidationRules(undefined);
      setSubredditError(undefined);
      // TODO: Signal failure to the user somehow
    }
  }

  const schema = createStandalonePostSchema(timezone, validationRules);

  return (
    <Flex direction="column" align="stretch" px={10} py={2}>
      {userInfo.state.currentPlan.redditAccounts?.length === 0 &&
        userInfo.state.userInfo.emailVerified && (
          <Banner
            title="No Reddit accounts connected"
            status="warning"
            description="At least 1 Reddit account connection is required to schedule a post."
            allowClose={false}
            buttonTitle={"Connect an account"}
            buttonOnClick={() => navigate(Paths.RedditAccounts)}
            hstackProps={{ mb: "4" }}
          />
        )}
      {userInfo.state.currentPlan.limits !== undefined &&
        userInfo.state.currentPlan.limits!.monthlyPostStats.scheduled >=
          (userInfo.state.currentPlan.limits!.monthlyPostStats.limit ??
            Number.MAX_SAFE_INTEGER) && (
          <Banner
            title="Scheduled post limit reached"
            status="warning"
            description="Upgrade your subscription to post more per month!"
            allowClose={false}
            buttonTitle={"Upgrade subscription"}
            buttonOnClick={() => navigate(Paths.Subscriptions)}
            hstackProps={{ mb: "4" }}
          />
        )}
      <Formik
        initialValues={props.initialValues}
        validationSchema={schema}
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
                title={props.title}
                description={props.description}
              />
              {props.showPostType && (
                <RadioButtonGroup
                  id="type"
                  defaultValue="link"
                  size={"md"}
                  {...formik.getFieldProps("type")}
                  onChange={(updatedValue) => {
                    if (
                      (updatedValue === "text" &&
                        (validationRules?.subreddit.text_enabled ?? true)) ||
                      (updatedValue === "image" &&
                        (validationRules?.subreddit.images_enabled ?? true)) ||
                      (updatedValue === "link" &&
                        (validationRules?.subreddit.links_enabled ?? true))
                    ) {
                      formik.setFieldValue("type", updatedValue, true);
                    }
                  }}
                >
                  <RadioButton
                    isDisabled={
                      validationRules?.subreddit.text_enabled === false ?? false
                    }
                    leftIcon={<FiFileText />}
                    value="text"
                  >
                    Text
                  </RadioButton>
                  <RadioButton
                    isDisabled={
                      validationRules?.subreddit.links_enabled === false ??
                      false
                    }
                    leftIcon={<FiLink />}
                    value="link"
                  >
                    Link
                  </RadioButton>
                  <RadioButton
                    isDisabled={
                      validationRules?.subreddit.images_enabled === false ??
                      false
                    }
                    leftIcon={<FiImage />}
                    value="image"
                  >
                    Image
                  </RadioButton>
                </RadioButtonGroup>
              )}
            </Stack>
            <Divider mt={4} mb={6}></Divider>
            <form onSubmit={formik.handleSubmit}>
              <Stack spacing={"4"} direction={"column"}>
                <FormControl>
                  <FormLabel htmlFor="account">Reddit Account</FormLabel>
                  <RedditAccountSelect
                    onChangeCallback={(account) => {
                      formik.setFieldValue("account", account, true);
                      onContextChange(account, formik.values.subreddit, formik);
                    }}
                    value={formik.values.account}
                    showAddNewAccount={true}
                    selectProps={{
                      // ...formik.getFieldProps("account"),
                      // id: "account",
                      placeholder: "Select Reddit account",
                      backgroundColor: "bg-surface",
                      isDisabled: subredditLoading,
                      isInvalid:
                        formik.touched.account &&
                        formik.errors.account !== undefined,
                    }}
                  />
                </FormControl>
                <FormControl
                  isInvalid={
                    formik.touched.subreddit === true &&
                    (formik.errors.subreddit !== undefined ||
                      subredditError !== undefined)
                  }
                  isDisabled={subredditLoading} // TODO: isReadOnly doesn't work for some reason
                >
                  <FormLabel htmlFor="subreddit">Subreddit</FormLabel>
                  <InputGroup>
                    <InputLeftAddon>r/</InputLeftAddon>
                    <Input
                      id="subreddit"
                      isRequired={true}
                      {...formik.getFieldProps("subreddit")}
                      onBlur={(event) => {
                        if (event.target.value.trim() !== lastSubreddit) {
                          onContextChange(
                            formik.values.account,
                            event.target.value,
                            formik
                          );
                        }
                        formik.getFieldProps("subreddit").onBlur(event);
                      }}
                      onChange={(event) => {
                        setSubredditError(undefined);
                        formik.getFieldProps("subreddit").onChange(event);
                      }}
                    />
                    {subredditLoading && (
                      <InputRightElement children={<Spinner />} />
                    )}
                  </InputGroup>
                  <FormErrorMessage>
                    {formik.errors.subreddit ||
                      (subredditError !== undefined
                        ? subredditErrorToSupport[subredditError.reason]
                        : undefined)}
                  </FormErrorMessage>
                </FormControl>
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
                      isDisabled={
                        validationRules?.subreddit.text_body_mode ===
                        "title_only"
                      }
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
                        formik.setFieldValue("imageLink", link, true);
                      }}
                      onUploadFailure={() =>
                        alert("Upload failed. Try again later.")
                      }
                      onDeleteClick={() =>
                        formik.setFieldValue("imageLink", "", true)
                      }
                    />
                    <FormHelperText>
                      Images are anonymously uploaded to imgur.
                    </FormHelperText>
                  </FormControl>
                </Flex>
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
                        alert(JSON.stringify(formik.values));
                        formik.setFieldValue("day", day, true);
                        formik.setFieldTouched("day", true, false);
                      }}
                      value={formik.values.day}
                      fromDate={fromDate.toJSDate()}
                      toDate={toDate.toJSDate()}
                    />
                    {/* <IconButton aria-label="Magic scheduler" icon={<FaMagic/>}></IconButton>
                    </Stack> */}
                    <FormErrorMessage>{formik.errors.day}</FormErrorMessage>
                  </FormControl>
                  <FormControl
                    isInvalid={
                      (formik.touched.hour &&
                        formik.errors.hour !== undefined) ||
                      (formik.touched.minute &&
                        formik.errors.minute !== undefined)
                    }
                  >
                    <FormLabel>Time</FormLabel>
                    <TimeSelect
                      twentyFourHour={
                        userInfo.state.userInfo.settings?.use_24_hour_time ??
                        false
                      }
                      hour={formik.values.hour}
                      minute={formik.values.minute}
                      onTimeChange={async (hour, minute) => {
                        await formik.setFieldValue("hour", hour, true);
                        await formik.setFieldValue("minute", minute, true);
                        formik.setFieldTouched("hour", true, false);
                        formik.setFieldTouched("minute", true, false);
                      }}
                    ></TimeSelect>
                    <FormHelperText>
                      Using timezone{" "}
                      {userInfo.state.userInfo.settings?.timezone ??
                        Intl.DateTimeFormat().resolvedOptions().timeZone}
                    </FormHelperText>
                    <FormErrorMessage>
                      {formik.errors.hour ?? formik.errors.minute}
                    </FormErrorMessage>
                  </FormControl>
                </Stack>
                <Stack
                  direction={{ base: "column", md: "row" }}
                  spacing={{ base: "4", md: "8" }}
                >
                  <FormControl>
                    <FormLabel>Post Tags</FormLabel>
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
                            isDisabled={
                              validationRules?.subreddit.spoilers_enabled ===
                                false ?? false
                            }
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
                            isDisabled={
                              (validationRules?.subreddit
                                .original_content_enabled === false ||
                                validationRules?.subreddit
                                  .original_content_required === true) ??
                              false
                            }
                            onChange={(event) =>
                              formik.setFieldValue(
                                "originalContent",
                                event.target.checked
                              )
                            }
                          >
                            OC
                          </Checkbox>
                        </Stack>
                      </Stack>
                    </CheckboxGroup>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Flair</FormLabel>
                    <Select
                      placeholder="(not yet implemented)"
                      backgroundColor="bg-surface"
                      isDisabled={true}
                    />
                  </FormControl>
                </Stack>
                <Flex direction={"column"}>
                  <FormLabel>More Options</FormLabel>
                  <Stack
                    borderWidth="1px"
                    backgroundColor="bg-surface"
                    padding={4}
                    spacing={"5"}
                    borderRadius="lg"
                    direction={{ base: "row" }}
                  >
                    <FormControl display="flex" alignItems="center">
                      <FormLabel htmlFor="send-replies-to-inbox" mb="0">
                        Send Replies to Inbox
                      </FormLabel>
                      <Switch
                        id="send-replies-to-inbox"
                        size={"md"}
                        isChecked={formik.values.repliesToInbox}
                        {...formik.getFieldProps("repliesToInbox")}
                      />
                    </FormControl>
                    <FormControl display="flex" alignItems="center">
                      <FormLabel htmlFor="enable-post-deletion" mb="0">
                        Enable Post Deletion
                      </FormLabel>
                      <Switch
                        id="enable-post-deletion"
                        size={"md"}
                        isChecked={formik.values.postDeletionEnabled}
                        {...formik.getFieldProps("postDeletionEnabled")}
                      />
                    </FormControl>
                  </Stack>
                </Flex>
                {formik.values.postDeletionEnabled && (
                  <Flex direction={"column"}>
                    <FormLabel>Auto-Deletion Options</FormLabel>
                    <Stack
                      borderWidth="1px"
                      backgroundColor="bg-surface"
                      padding={4}
                      spacing={"5"}
                      borderRadius="lg"
                      direction={{ base: "row" }}
                    >
                      Hours Until Deletion
                      <FormControl display="flex" alignItems="center">
                        <FormLabel
                          whiteSpace={"nowrap"}
                          htmlFor="autodeletion-interval-in-hours"
                          mb="0"
                        >
                          Delete post in hours:
                        </FormLabel>
                        <NumberInput
                          id="autodeletion-interval-in-hours"
                          min={1}
                          max={96}
                          {...formik.getFieldProps(
                            "autodeletionIntervalInHours"
                          )}
                          onChange={async (strVal, intVal) =>
                            await formik.setFieldValue(
                              "autodeletionIntervalInHours",
                              intVal,
                              false
                            )
                          }
                        >
                          <NumberInputField />
                          <NumberInputStepper>
                            <NumberIncrementStepper />
                            <NumberDecrementStepper />
                          </NumberInputStepper>
                        </NumberInput>
                      </FormControl>
                      <FormControl display="flex" alignItems="center">
                        <FormLabel
                          whiteSpace={"nowrap"}
                          htmlFor="autodeletion-karma-threshold"
                          mb="0"
                        >
                          If score is below:
                        </FormLabel>
                        <NumberInput
                          id="autodeletion-karma-threshold"
                          isDisabled={
                            formik.values.postDeletionKarmaThresholdEnabled !==
                            true
                          }
                          min={1}
                          {...formik.getFieldProps(
                            "autodeletionKarmaThreshold"
                          )}
                          onChange={async (strVal, intVal) =>
                            await formik.setFieldValue(
                              "autodeletionKarmaThreshold",
                              intVal,
                              false
                            )
                          }
                        >
                          <NumberInputField />
                          <NumberInputStepper>
                            <NumberIncrementStepper />
                            <NumberDecrementStepper />
                          </NumberInputStepper>
                        </NumberInput>
                        <Switch
                          ml={4}
                          id="enable-score-threshold"
                          size={"md"}
                          isChecked={
                            formik.values.postDeletionKarmaThresholdEnabled
                          }
                          {...formik.getFieldProps(
                            "postDeletionKarmaThresholdEnabled"
                          )}
                        />
                      </FormControl>
                    </Stack>
                  </Flex>
                )}
                <Stack pt={4} direction={{ base: "column", md: "row-reverse" }}>
                  <Button
                    isDisabled={!formik.isValid}
                    colorScheme={"blue"}
                    isLoading={submitting}
                    onClick={async (_event) => {
                      setSubmitting(true);
                      const success = await props.onSubmit(
                        formik.values,
                        validationRules!
                      );
                      if (success) {
                        navigate(props.onSubmitLocation, { replace: true });
                      }
                      setSubmitting(false);
                    }}
                  >
                    {`${props.actionName} Post`}
                  </Button>
                  {props.showSecondaryButton && (
                    <Button
                      isDisabled={!formik.isValid}
                      colorScheme={"gray"}
                      isLoading={submitting}
                      onClick={async (_event) => {
                        setSubmitting(true);
                        const success = await props.onSubmit(
                          formik.values,
                          validationRules!
                        );
                        if (success) {
                          formik.resetForm();
                        }
                        setSubmitting(false);
                      }}
                    >
                      {`${props.actionName} + Create New`}
                    </Button>
                  )}
                  {props.showCancelButton && (
                    <Button
                      colorScheme={"gray"}
                      isDisabled={submitting}
                      onClick={() =>
                        navigate(props.onSubmitLocation, { replace: true })
                      }
                    >
                      {"Cancel"}
                    </Button>
                  )}
                </Stack>
              </Stack>
            </form>
          </>
        )}
      </Formik>
    </Flex>
  );
}

function showIf<T>(state: T, value: T) {
  return state === value ? "flex" : "none";
}

export default StandalonePostForm;

function updateFormWithNewRules(
  newRules: RedditPostValidationRules,
  formik: any
) {
  if (!newRules.subreddit.original_content_enabled) {
    formik.setFieldValue("originalContent", false);
  }
  if (newRules.subreddit.original_content_required) {
    formik.setFieldValue("originalContent", true);
  }
  if (!newRules.subreddit.spoilers_enabled) {
    formik.setFieldValue("spoilers", false);
  }
  if (!newRules.subreddit.images_enabled && formik.values.type === "image") {
    formik.setFieldValue(
      "type",
      newRules.subreddit.links_enabled ? "link" : "text"
    );
  }
  if (!newRules.subreddit.links_enabled && formik.values.type !== "text") {
    formik.setFieldValue("type", "text");
  }
  if (!newRules.subreddit.text_enabled && formik.values.type === "text") {
    formik.setFieldValue("type", "link");
  }
}

const subredditErrorToSupport: Record<SubredditAccessError["reason"], string> =
  {
    banned: "This subreddit has been banned.",
    private: "This subreddit is private or quarantined.",
    noexist: "This subreddit does not exist.",
    user: "Cannot post to another user's personal subreddit.",
  };
