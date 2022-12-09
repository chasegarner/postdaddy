import { Button, Container, Divider, Flex, Stack } from "@chakra-ui/react";
import React from "react";
import { useNavigate } from "react-router-dom";
import "react-day-picker/dist/style.css";
import { HeadingGroup } from "../UserSettings/HeadingGroup";
import { useUserInfo } from "../../context/UserInfoContext";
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
import { CreatePostViewBase } from "./CreatePostViewBase";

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
  const navigate = useNavigate();
  const userInfo = useUserInfo();
  const [submitting, setSubmitting] = React.useState(false);

  return (
    <CreatePostViewBase
      initialValues={props.initialValues}
      formAutoRespondsToValidationRules={true}
    >
      {(managed) => {
        return (
          <Container mt={4} maxW={"6xl"}>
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
              <HeadingGroup
                title={props.title}
                description={props.description}
              />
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
                  display={showIf(managed.formik.values.type, "image")}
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
                  <Button
                    isDisabled={!managed.formik.isValid}
                    colorScheme={"blue"}
                    isLoading={submitting}
                    onClick={async (_event) => {
                      setSubmitting(true);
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
                  {props.showSecondaryButton && (
                    <Button
                      isDisabled={!managed.formik.isValid}
                      colorScheme={"gray"}
                      isLoading={submitting}
                      onClick={async (_event) => {
                        setSubmitting(true);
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
      }}
    </CreatePostViewBase>
  );
}

function showIf<T>(state: T, value: T) {
  return state === value ? "flex" : "none";
}
