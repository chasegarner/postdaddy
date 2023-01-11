import React from "react";
import "react-day-picker/dist/style.css";
import { useFormik } from "formik";
import { useUserInfo } from "../../context/UserInfoContext";
import {
  createStandalonePostSchema,
  CreateStandalonePostSchema,
} from "../../model/standalone";
import * as Yup from "yup";
import { runGetRequest } from "../../utils";
import {
  RedditPostValidationRules,
  SubredditAccessError,
} from "../../model/validation";
import { getApiEndpoint } from "../../api/base";
import { getSubredditLinkFlair, LinkFlair } from "../../api/subreddits";

interface ManagedState<T extends CreateStandalonePostSchema> {
  formik: ReturnType<typeof useFormik<Yup.InferType<T>>>;
  onContextChange: (
    account: string,
    subreddit: string,
    formikInstance: ReturnType<typeof useFormik<Yup.InferType<T>>>
  ) => void;
  subredditLoading: boolean;
  validationRules: RedditPostValidationRules | undefined;
  timezone: string | undefined;
  subredditError: SubredditAccessError | undefined;
  clearSubredditError: () => void;
  lastSubreddit: string | undefined;
  use24HourTime: boolean;
  linkFlair: LinkFlair[] | undefined;
}

interface Props<T extends CreateStandalonePostSchema> {
  initialValues: Yup.InferType<T>;
  children: (state: ManagedState<T>) => JSX.Element;
  formAutoRespondsToValidationRules: boolean;
  startTouched?: boolean;
}

// TODO: Shallow comparison on difference between initialValues and current values
// to disable submit button.

export function CreatePostViewBase<T extends CreateStandalonePostSchema>(
  props: Props<T>
) {
  const userInfo = useUserInfo();
  const [validationRules, setValidationRules] = React.useState<
    RedditPostValidationRules | undefined
  >(undefined);
  const [linkFlair, setLinkFlair] = React.useState<LinkFlair[] | undefined>();
  const [subredditError, setSubredditError] = React.useState<
    SubredditAccessError | undefined
  >(undefined);
  const [subredditLoading, setSubredditLoading] = React.useState(false);
  const [lastSubreddit, setLastSubreddit] = React.useState<
    string | undefined
  >();

  const timezone = userInfo.state.userInfo.settings?.timezone ?? undefined;
  const use24HourTime =
    userInfo.state.userInfo.settings?.use_24_hour_time ?? false;

  const schema = createStandalonePostSchema(timezone, validationRules);

  async function revalidateForm() {
    await formik.validateForm();
  }

  React.useEffect(() => {
    revalidateForm();
  }, [validationRules]);

  const formik = useFormik({
    initialValues: props.initialValues,
    validationSchema: schema,
    onSubmit: async (values) => {},
    validateOnMount: true,
    initialTouched:
      props.startTouched === true ? markAllAsTouched(schema.fields) : {},
  });

  async function onContextChange(
    account: string,
    subreddit: string,
    formikInstance: typeof formik
  ) {
    if (subreddit.trim() === "" || subreddit.trim().length < 3) {
      setValidationRules(undefined);
      setLastSubreddit(undefined);
      setLinkFlair(undefined);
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

    // TODO: Await this and the last call at the same time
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
        if (props.formAutoRespondsToValidationRules) {
          updateFormWithNewRules(newRules, formikInstance);
        }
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

  return props.children({
    formik,
    onContextChange,
    subredditLoading,
    validationRules,
    timezone,
    subredditError,
    clearSubredditError: () => setSubredditError(undefined),
    lastSubreddit,
    use24HourTime,
    linkFlair,
  });
}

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
  if (!newRules.subreddit.images_enabled && formik.values.type === "media") {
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

function markAllAsTouched(obj: object) {
  const touched: any = {};
  for (const k in obj) {
    touched[k] = true;
  }
  return touched;
}
