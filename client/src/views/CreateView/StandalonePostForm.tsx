import {
  Button,
  Container,
  Divider,
  Flex,
  Stack,
  Tooltip,
} from "@chakra-ui/react";
import React from "react";
import {
  unstable_useBlocker as useBlocker,
  useNavigate,
} from "react-router-dom";
import "react-day-picker/dist/style.css";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { CreateStandalonePostSchema } from "../../model/standalone";
import * as Yup from "yup";
import { Paths } from "../../routes";
import { Banner } from "../../components/Banner";
import { RedditPostValidationRules } from "../../model/validation";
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
import { FormPostTypeRadio } from "./controls/FormPostTypeRadio";
import { useApplicationContext } from "../../context/UserInfoContext";
import { useBasePostEditor } from "./hooks";
import DialogBox from "../../components/DialogBox";
import { useBeforeUnload } from "../../hooks/unload";

type PostType = "text" | "link" | "media";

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
  newPost: boolean;
}

export function StandalonePostForm<T extends CreateStandalonePostSchema>(
  props: StandalonePostFormProps<T>
) {
  const navigate = useNavigate();
  const appContext = useApplicationContext();
  const [submitting, setSubmitting] = React.useState(false);

  const managed = useBasePostEditor(props.initialValues, true);

  const isBlocked = managed.formik.dirty && submitting === false;
  const blocker = useBlocker(isBlocked);
  useBeforeUnload(
    "Are you sure you want to quit editing? This post will not be saved.",
    isBlocked
  );

  const postLimitExceeded =
    props.newPost &&
    appContext.context.reddit.post_stats.scheduled >=
      (appContext.subscription.limits.reddit.posts ?? Number.MAX_SAFE_INTEGER);

  const actionButtonDisabled =
    !managed.formik.isValid || !managed.formik.dirty || postLimitExceeded;
  let actionButtonDisabledReason: string | undefined;

  if (!managed.formik.isValid && managed.formik.dirty) {
    actionButtonDisabledReason = "Post is incomplete or has errors";
  } else if (!managed.formik.dirty && !props.newPost) {
    actionButtonDisabledReason = "Post not updated";
  } else if (postLimitExceeded) {
    actionButtonDisabledReason =
      "Out of monthly posts; upgrade your PostDaddy account to schedule more posts";
  }

  const actionButton = (
    <Button
      isDisabled={actionButtonDisabled}
      colorScheme={"blue"}
      isLoading={submitting}
      onClick={async (_event) => {
        setSubmitting(true);
        const errors = await managed.formik.validateForm();
        if (Object.keys(errors).length > 0) {
          setSubmitting(false);
          return;
        }
        const success = await props.onSubmit(
          managed.formik.values,
          managed.validationRules!
        );
        if (success) {
          navigate(props.onSubmitLocation, { replace: true });
        }
        setSubmitting(false);
      }}
    >
      {`${props.actionName} Post`}
    </Button>
  );

  const secondaryButton = (
    <Button
      isDisabled={actionButtonDisabled}
      colorScheme={"gray"}
      isLoading={submitting}
      onClick={async (_event) => {
        setSubmitting(true);
        const errors = await managed.formik.validateForm();
        if (Object.keys(errors).length > 0) {
          setSubmitting(false);
          return;
        }
        const success = await props.onSubmit(
          managed.formik.values,
          managed.validationRules!
        );
        if (success) {
          managed.formik.resetForm();
        }
        setSubmitting(false);
      }}
    >
      {`${props.actionName} + Create New`}
    </Button>
  );

  return (
    <Container py="8" maxW={"7xl"}>
      <DialogBox
        title="Cancel Post?"
        okButtonTitle="Discard Post"
        okButtonAction={() => blocker.proceed?.()}
        okButtonProps={{ colorScheme: "red" }}
        cancelButtonTitle="Keep Editing"
        isOpen={blocker.state === "blocked"}
        onClose={() => blocker.reset?.()}
        shouldRemoveClose
      >
        Are you sure you want to quit editing? This post will not be saved.
      </DialogBox>
      {appContext.context.reddit.accounts.length === 0 &&
        appContext.user.email_verified && (
          <Banner
            title="No Reddit accounts connected"
            status="warning"
            description="At least 1 Reddit account connection is required to schedule a post."
            allowClose={false}
            buttonTitle={"Connect an account"}
            buttonOnClick={() => navigate(Paths.RedditAccounts)}
            rounded={true}
            hstackProps={{ mb: "4" }}
          />
        )}
      {postLimitExceeded && (
        <Banner
          title="Scheduled post limit reached"
          status="warning"
          description="Upgrade your subscription to post more per month!"
          allowClose={false}
          buttonTitle={"Upgrade subscription"}
          buttonOnClick={() => navigate(Paths.Subscription)}
          hstackProps={{ mb: "6" }}
          rounded={true}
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
            formik={managed.formik}
            validationRules={managed.validationRules}
            reactive={true}
          />
        )}
      </Stack>
      <Divider mt={4} mb={6}></Divider>
      <form onSubmit={managed.formik.handleSubmit}>
        <Stack spacing={"4"} direction={"column"}>
          <FormRedditAccountSelect
            formik={managed.formik}
            changeContext={managed.onContextChange}
            subredditLoading={managed.subredditLoading}
            showAddNewAccount={true}
          />
          <FormSubredditSelect
            formik={managed.formik}
            subredditLoading={managed.subredditLoading}
            subredditError={managed.subredditError}
            changeContext={managed.onContextChange}
            lastSubreddit={managed.lastSubreddit}
            clearSubredditError={managed.clearSubredditError}
          />
          <FormTitleInput formik={managed.formik} />
          <Flex display={showIf(managed.formik.values.type, "text")}>
            <FormTextBodyInput
              formik={managed.formik}
              validationRules={managed.validationRules}
              reactive={true}
            />
          </Flex>
          <Flex display={showIf(managed.formik.values.type, "link")}>
            <FormLinkInput formik={managed.formik} />
          </Flex>
          <Flex
            direction={"column"}
            display={showIf(managed.formik.values.type, "media")}
          >
            <FormImageInput formik={managed.formik} />
          </Flex>
          <Stack
            direction={{ base: "column", md: "row" }}
            spacing={{ base: "4", md: "8" }}
          >
            <FormDateInput
              formik={managed.formik}
              timezone={managed.timezone}
            />
            <FormTimeInput
              formik={managed.formik}
              timezone={managed.timezone}
              use24HourTime={managed.use24HourTime}
              lastSubreddit={managed.lastSubreddit}
            />
          </Stack>
          <Stack
            direction={{ base: "column", md: "row" }}
            spacing={{ base: "4", md: "8" }}
          >
            <FormPostTags
              formik={managed.formik}
              validationRules={managed.validationRules}
              reactive={true}
            />
            <FormPostFlair
              formik={managed.formik}
              linkFlair={managed.linkFlair}
            />
          </Stack>
          <FormMoreOptions formik={managed.formik} />
          {managed.formik.values.addComment && (
            <Flex>
              <FormAutoCommentInput formik={managed.formik} />
            </Flex>
          )}
          {managed.formik.values.postDeletionEnabled && (
            <FormPostDeletionOptions formik={managed.formik} />
          )}
          <Stack pt={4} direction={{ base: "column", md: "row-reverse" }}>
            <Tooltip
              label={actionButtonDisabledReason}
              isDisabled={!actionButtonDisabled}
            >
              <span>{actionButton}</span>
            </Tooltip>
            {props.showSecondaryButton && (
              <Tooltip
                label={actionButtonDisabledReason}
                isDisabled={!actionButtonDisabled}
              >
                <span>{secondaryButton}</span>
              </Tooltip>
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
    </Container>
  );
}

function showIf<T>(state: T, value: T) {
  return state === value ? "flex" : "none";
}
