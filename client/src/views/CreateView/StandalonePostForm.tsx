import { Button, Divider, Flex, Stack } from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import "react-day-picker/dist/style.css";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { useFormik } from "formik";
import { useUserInfo } from "../../context/UserInfoContext";
import {
  createStandalonePostSchema,
  CreateStandalonePostSchema,
} from "../../model/standalone";
import * as Yup from "yup";
import { Paths } from "../../routes";
import { Banner } from "../../components/Banner";
import { runGetRequest } from "../../utils";
import {
  RedditPostValidationRules,
  SubredditAccessError,
} from "../../model/validation";
import { getApiEndpoint } from "../../api/base";
import { getSubredditLinkFlair, LinkFlair } from "../../api/subreddits";
import { FormRedditAccountSelect } from "./controls/FormRedditAccountSelect";
import { FormSubredditSelect } from "./controls/FormSubredditSelect";
import { FormTitleInput } from "./controls/FormTitleInput";
import { FormTextBodyInput } from "./controls/FormTextBodyInput";
import { FormLinkInput } from "./controls/FormLinkInput";
import { FormImageInput } from "./controls/FormImageInput";
import { FormDateInput } from "./controls/FormDateInput";
import { FormTimeInput } from "./controls/FormTimeInput";
import { FormPostTags } from "./controls/FormPostTags";
import { FormPostFlair } from "./controls/FormPostFlair";
import { FormPostDeletionOptions } from "./controls/FormPostDeletionOptions";
import { FormAutoCommentInput } from "./controls/FormAutoCommentInput";
import { FormMoreOptions } from "./controls/FormMoreOptions";
import { FormikType } from "./shared";
import { FormPostTypeRadio } from "./controls/FormPostTypeRadio";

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

export function StandalonePostForm<T extends CreateStandalonePostSchema>(
  props: StandalonePostFormProps<T>
) {
  const userInfo = useUserInfo();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = React.useState(false);
  const [validationRules, setValidationRules] = React.useState<
    RedditPostValidationRules | undefined
  >(undefined);
  const [linkFlair, setLinkFlair] = React.useState<LinkFlair[] | undefined>();
  const [subredditError, setSubredditError] = React.useState<
    SubredditAccessError | undefined
  >(undefined);
  const [subredditLoading, setSubredditLoading] = React.useState(false);

  const [lastSubreddit, setLastSubreddit] = React.useState("");

  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;
  const use24HourTime =
    userInfo.state.userInfo.settings?.use_24_hour_time ?? false;

  const schema = createStandalonePostSchema(timezone, validationRules);

  const formik = useFormik({
    initialValues: props.initialValues,
    validationSchema: schema,
    onSubmit: async (values) => console.log(values),
    validateOnMount: true,
  });

  async function onContextChange(
    account: string,
    subreddit: string,
    formikInstance: typeof formik
  ) {
    if (subreddit.trim() === "" || subreddit.trim().length < 3) {
      setValidationRules(undefined);
      return;
    }

    setSubredditLoading(true);
    const response = await runGetRequest(
      getApiEndpoint("reddit/subreddit/rules"),
      {
        account,
        subreddit,
      }
    );

    const [success, flairResponse] = await getSubredditLinkFlair(
      account,
      subreddit
    );

    if (success) {
      setLinkFlair(flairResponse.flair);
    }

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
        updateFormWithNewRules(newRules, formikInstance);
      }
    } else {
      setValidationRules(undefined);
      setSubredditError(undefined);
      // TODO: Signal failure to the user somehow
    }
  }

  // TODO: Bug, edit form doesn't work since validationrules isn't defined on statup
  React.useEffect(() => {
    props.initialValues;
    onContextChange(
      props.initialValues.account,
      props.initialValues.subreddit,
      formik
    );
  }, []);

  return (
    <>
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
            buttonOnClick={() => navigate(Paths.Subscription)}
            hstackProps={{ mb: "4" }}
          />
        )}
      <Stack
        alignItems={{ base: "stretch", md: "flex-end" }}
        direction={{ base: "column", md: "row" }}
        justifyContent={"space-between"}
      >
        <HeadingGroup title={props.title} description={props.description} />
        {props.showPostType && (
          <FormPostTypeRadio
            formik={formik}
            validationRules={validationRules}
          />
        )}
      </Stack>
      <Divider mt={4} mb={6}></Divider>
      <form onSubmit={formik.handleSubmit}>
        <Stack spacing={"4"} direction={"column"}>
          <FormRedditAccountSelect
            formik={formik}
            changeContext={onContextChange}
            subredditLoading={subredditLoading}
          />
          <FormSubredditSelect
            formik={formik}
            subredditLoading={subredditLoading}
            subredditError={subredditError}
            changeContext={onContextChange}
            lastSubreddit={lastSubreddit}
            clearSubredditError={() => setSubredditError(undefined)}
          />
          <FormTitleInput formik={formik} />
          <Flex display={showIf(formik.values.type, "text")}>
            <FormTextBodyInput
              formik={formik}
              validationRules={validationRules}
            />
          </Flex>
          <Flex display={showIf(formik.values.type, "link")}>
            <FormLinkInput formik={formik} />
          </Flex>
          <Flex
            direction={"column"}
            display={showIf(formik.values.type, "image")}
          >
            <FormImageInput formik={formik} />
          </Flex>
          <Stack
            direction={{ base: "column", md: "row" }}
            spacing={{ base: "4", md: "8" }}
          >
            <FormDateInput formik={formik} timezone={timezone} />
            <FormTimeInput
              formik={formik}
              timezone={timezone}
              use24HourTime={use24HourTime}
            />
          </Stack>
          <Stack
            direction={{ base: "column", md: "row" }}
            spacing={{ base: "4", md: "8" }}
          >
            <FormPostTags formik={formik} validationRules={validationRules} />
            <FormPostFlair formik={formik} linkFlair={linkFlair} />
          </Stack>
          <FormMoreOptions formik={formik} />
          {formik.values.addComment && (
            <Flex>
              <FormAutoCommentInput formik={formik} />
            </Flex>
          )}
          {formik.values.postDeletionEnabled && (
            <FormPostDeletionOptions formik={formik} />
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
  );
}

function showIf<T>(state: T, value: T) {
  return state === value ? "flex" : "none";
}

function updateFormWithNewRules(
  newRules: RedditPostValidationRules,
  formik: FormikType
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
