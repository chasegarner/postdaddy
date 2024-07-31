import React from "react";
import "react-day-picker/dist/style.css";
import { FormikProps, useFormik } from "formik";
import {
  useApplicationData,
  useDatePreferences,
} from "@/context/ApplicationStateContext";
import {
  BaseCampaignPostSchema,
  BaseCampaignPostState,
  createBaseCampaignSchema,
  createStandalonePostSchema,
  StandalonePostSchema,
  StandalonePostState,
} from "@/model/standalone";
import * as Yup from "yup";
import {
  RedditPostValidationRules,
  SubredditAccessError,
} from "@/model/validation";
import {
  getSubredditLinkFlair,
  getSubredditRules,
  LinkFlair,
} from "@/api/subreddits";
import {
  NotificationType,
  showNotification,
} from "@/context/NotificationContext";
import { useToast } from "@chakra-ui/react";
import { ContentFile, getContentFile } from "@/api/content";
import {
  PostWarning,
  WarningContextFields,
  getRedditPostWarnings,
} from "@/api/warnings";
import { makeDateFromData } from "./shared";

interface ManagedEditorState<T extends StandalonePostSchema> {
  formik: ReturnType<typeof useFormik<Yup.InferType<T>>>;
  hasAccounts: boolean;
  subreddit: {
    loading: boolean;
    accessError: SubredditAccessError | undefined;
    validationRules: RedditPostValidationRules | undefined;
    linkFlair: LinkFlair[] | "error" | undefined;
    guardrailsOff: boolean;
    displayName: string;
  };
  timezone: string | undefined;
  use24HourTime: boolean;
  media: {
    file: ContentFile | "loading" | "unknown" | undefined;
    setFile: (file: ContentFile | "loading" | "unknown" | undefined) => void;
    nsfwLocked: boolean;
  };
  // warnings: {
  //   warnings: PostWarning[] | "error";
  //   warningsLoading: boolean;
  // };
}

interface BaseCampaignEditorState<T extends BaseCampaignPostSchema> {
  formik: ReturnType<typeof useFormik<Yup.InferType<T>>>;
  timezone: string | undefined;
  use24HourTime: boolean;
  hasAccounts: boolean;
  media: {
    file: ContentFile | "loading" | "unknown" | undefined;
    setFile: (file: ContentFile | "loading" | "unknown" | undefined) => void;
    nsfwLocked: boolean;
  };
}

export type FormTouchType = "none" | "all" | "non-default";

type BaseEditorOptions<T extends StandalonePostSchema> = {
  initialValues: Yup.InferType<T>;
  formAutoRespondsToValidationRules: boolean;
  startTouched?: FormTouchType;
  onAccountDisconnectionError?: (username: string) => void;
};

type BaseCampaignEditorOptions<T extends BaseCampaignPostSchema> = {
  initialValues: Yup.InferType<T>;
  onAccountDisconnectionError?: (username: string) => void;
};

export function useBasePostEditor<T extends StandalonePostSchema>(
  options: BaseEditorOptions<T>,
) {
  const {
    initialValues,
    formAutoRespondsToValidationRules,
    startTouched,
    onAccountDisconnectionError,
  } = options;

  const toast = useToast();

  const [validationRules, setValidationRules] = React.useState<
    RedditPostValidationRules | undefined
  >(undefined);
  const [linkFlair, setLinkFlair] = React.useState<
    LinkFlair[] | "error" | undefined
  >();
  const [subredditError, setSubredditError] = React.useState<
    SubredditAccessError | undefined
  >(undefined);
  const [subredditLoading, setSubredditLoading] = React.useState(false);
  const [subredditDisplayName, setSubredditDisplayName] = React.useState("");
  const [guardrailsOff, setGuardrailsOff] = React.useState(false);

  const { timezone, use24HourTime } = useDatePreferences();

  const knownAccounts = useApplicationData().context.reddit.accounts;
  const knownAccountNames = knownAccounts.map((account) => account.username);

  const schema = React.useMemo(
    () =>
      createStandalonePostSchema(
        knownAccountNames,
        timezone,
        validationRules,
        linkFlair === "error" ? undefined : linkFlair,
      ),
    [validationRules, timezone],
  );

  async function revalidateForm() {
    await formik.validateForm();
  }

  React.useEffect(() => {
    revalidateForm();
  }, [validationRules]);

  function performAdditonalValidation(values: StandalonePostState) {
    if (values.account.trim() !== "") {
      const matchingAccount = knownAccounts.find(
        (searchAccount) =>
          searchAccount.username.toLowerCase() === values.account.toLowerCase(),
      );
      if (matchingAccount !== undefined) {
        if (matchingAccount.linked === false) {
          return {
            account:
              "Account must be reauthorized with PostDaddy to schedule a post.",
          };
        }
      }
    }
    return;
  }

  const formik = useFormik({
    initialValues,
    validationSchema: schema,
    validate: performAdditonalValidation,
    onSubmit: async (values) => {},
    validateOnMount: true,
    initialTouched:
      startTouched === "all"
        ? markAllAsTouched(schema.fields)
        : startTouched === "non-default"
        ? markNonDefaultsAsTouched(initialValues)
        : {},
    enableReinitialize: true,
  });

  const mediaState = useManagedMedia(formik);
  // const postWarningsData = useEditorWarnings({
  //   account:
  //     formik.values.account.trim() === "" ? undefined : formik.values.account,
  //   fileId: formik.values.fileId,
  //   subreddit:
  //     formik.values.subreddit.trim() === ""
  //       ? undefined
  //       : formik.values.subreddit,
  //   scheduledDate: makeDateOrUndefined(formik.values, timezone),
  //   existingPostId: formik.values.existingPostId,
  // });

  async function onContextChange() {
    let account = formik.values.account;
    const subreddit = formik.values.subreddit;
    if (subreddit.trim() === "" || subreddit.trim().length < 3) {
      setGuardrailsOff(false);
      setValidationRules(undefined);
      setLinkFlair(undefined);
      setSubredditDisplayName("");
      return;
    }

    if (knownAccountNames.length < 1) {
      return;
    }

    // If the account is set to a recently disconnected account, set the account string to empty to use
    // another account's credentials to verify post parameters.
    const isAccountConnected = knownAccountNames.find(
      (knownAccount) => knownAccount.toLowerCase() === account.toLowerCase(),
    );
    if (!isAccountConnected) {
      account = "";
    }

    setSubredditLoading(true);

    const subredditRulesCall = getSubredditRules(subreddit, account);
    const subredditFlairCall = getSubredditLinkFlair(account, subreddit);

    const [rulesData, flairData] = await Promise.all([
      subredditRulesCall,
      subredditFlairCall,
    ]);

    const [rulesSuccess, rulesResponse, rulesCode] = rulesData;
    const [flairSuccess, flairResponse, flairCode] = flairData;

    // TODO: Have an option to manually switch off guard rails.

    if (flairSuccess) {
      setLinkFlair(flairResponse.flair);
    } else {
      setLinkFlair("error");
    }

    setSubredditLoading(false);

    if (rulesSuccess) {
      if (rulesResponse.available) {
        setValidationRules(rulesResponse.rules);
        setGuardrailsOff(false);
        setSubredditError(undefined);
        setSubredditDisplayName(rulesResponse.display_name ?? subreddit);
        if (formAutoRespondsToValidationRules) {
          updateFormWithNewRules(
            rulesResponse.rules,
            rulesResponse.display_name ?? subreddit,
            formik,
            toast,
          );
        }
      } else {
        setValidationRules(undefined);
        setGuardrailsOff(
          rulesResponse.code === "reddit_error" ||
            rulesResponse.code === "other",
        );
        setSubredditError(rulesResponse.code);
        setSubredditDisplayName(subreddit);
      }
    } else {
      setValidationRules(undefined);
      if (rulesCode !== 403 && flairCode !== 403) {
        setGuardrailsOff(true);
      }
      setSubredditError(undefined);
      setSubredditDisplayName(subreddit);
    }

    // TODO: Have a more information button that links to the knowledge base explaining the error.
    if (
      !rulesSuccess ||
      (!rulesResponse.available &&
        (rulesResponse.code === "reddit_error" ||
          rulesResponse.code === "other"))
    ) {
      if (rulesCode === 403 || flairCode === 403) {
        onAccountDisconnectionError?.(account);
      } else {
        showNotification(
          {
            title: "Validation Temporarily Unavailable",
            description: `PostDaddy cannot validate your post against the rules for r/${subreddit}. This may occur if Reddit is down. Before scheduling your post, manually verify that its contents meet the requirements for r/${subreddit}, or try again later.`,
            hasClose: true,
            type: NotificationType.Warning,
          },
          toast,
          {
            autoclose: false,
            reference: {
              id: "post-validation-unavailable",
              mode: "update",
            },
          },
        );
      }
    }
  }

  React.useEffect(() => {
    onContextChange();
  }, [formik.values.account, formik.values.subreddit]);

  React.useEffect(() => {
    setSubredditError(undefined);
  }, [formik.values.stagedSubreddit]);

  const state: ManagedEditorState<T> = {
    formik,
    hasAccounts: knownAccountNames.length > 0,
    subreddit: {
      loading: subredditLoading,
      validationRules,
      accessError: subredditError,
      linkFlair,
      guardrailsOff,
      displayName: subredditDisplayName,
    },
    timezone,
    use24HourTime,
    media: mediaState,
    // warnings: postWarningsData,
  };

  return state;
}

type FormikWithTypeAndFileIdFields = Pick<
  StandalonePostState,
  "fileId" | "type"
>;

function useManagedMedia<T extends FormikWithTypeAndFileIdFields>(
  formik: FormikProps<T>,
) {
  const [selectedFile, setSelectedFile] = React.useState<
    ContentFile | "loading" | "unknown" | undefined
  >();
  const [nsfwLocked, setNsfwLocked] = React.useState(false);

  const loadFile = async (fileId: string) => {
    const [success, response] = await getContentFile(fileId);

    if (success) {
      setSelectedFile(response.file);
    } else {
      setSelectedFile("unknown");
    }
  };

  React.useEffect(() => {
    const selectedFileId = formik.values.fileId;
    if (selectedFileId !== undefined && selectedFileId.trim() !== "") {
      loadFile(selectedFileId);
    }
  }, []);

  // Locks the NSFW option if media is classified as NSFW
  React.useEffect(() => {
    if (
      formik.values.type === "media" &&
      selectedFile !== "loading" &&
      selectedFile !== "unknown" &&
      selectedFile !== undefined
    ) {
      if (selectedFile.classification !== "sfw") {
        setNsfwLocked(true);
        formik.setFieldValue("nsfw", true);
      } else {
        setNsfwLocked(false);
        formik.setFieldValue("nsfw", false);
      }
    } else {
      setNsfwLocked(false);
    }
  }, [formik.values.type, selectedFile]);

  return {
    file: selectedFile,
    setFile: setSelectedFile,
    nsfwLocked,
  };
}

export function useBaseCampaignEditor<T extends BaseCampaignPostSchema>(
  options: BaseCampaignEditorOptions<T>,
) {
  const { initialValues, onAccountDisconnectionError } = options;

  const { timezone, use24HourTime } = useDatePreferences();

  const knownAccounts = useApplicationData().context.reddit.accounts;
  const knownAccountNames = knownAccounts.map((account) => account.username);

  const schema = React.useMemo(
    () => createBaseCampaignSchema(knownAccountNames),
    [knownAccountNames],
  );

  function performAdditonalValidation(values: BaseCampaignPostState) {
    if (values.account.trim() !== "") {
      const matchingAccount = knownAccounts.find(
        (searchAccount) =>
          searchAccount.username.toLowerCase() === values.account.toLowerCase(),
      );
      if (matchingAccount !== undefined) {
        if (matchingAccount.linked === false) {
          return {
            account:
              "Account must be reauthorized with PostDaddy to schedule a post.",
          };
        }
      }
    }
    return;
  }

  const formik = useFormik({
    initialValues,
    validationSchema: schema,
    validate: performAdditonalValidation,
    onSubmit: async (values) => {},
    validateOnMount: true,
    enableReinitialize: true,
  });

  const mediaState = useManagedMedia(formik);

  const state: BaseCampaignEditorState<T> = {
    formik,
    timezone,
    use24HourTime,
    hasAccounts: knownAccountNames.length > 0,
    media: mediaState,
  };

  return state;
}

function updateFormWithNewRules(
  newRules: RedditPostValidationRules,
  subredditDisplayName: string,
  formik: any,
  toast: ReturnType<typeof useToast>,
) {
  if (!newRules.original_content_enabled) {
    formik.setFieldValue("originalContent", false);
  }
  if (newRules.original_content_required) {
    formik.setFieldValue("originalContent", true);
  }
  if (!newRules.spoilers_enabled) {
    formik.setFieldValue("spoilers", false);
  }
  if (!newRules.links_enabled && formik.values.type !== "text") {
    showNotification(
      {
        title: "Post Type Changed",
        description: `The post type was changed because "r/${subredditDisplayName}" only supports text posts.`,
        type: NotificationType.Informational,
        hasClose: true,
      },
      toast,
    );
    formik.setFieldValue("type", "text");
  } else if (!newRules.text_enabled && formik.values.type === "text") {
    showNotification(
      {
        title: "Post Type Changed",
        description: `The post type was changed because "r/${subredditDisplayName}" does not support text posts.`,
        type: NotificationType.Informational,
        hasClose: true,
      },
      toast,
    );
    formik.setFieldValue("type", "link");
  }
}

function markAllAsTouched(obj: object) {
  const touched: any = {};
  for (const k in obj) {
    if (Object.hasOwn(obj, k)) {
      touched[k] = true;
    }
  }
  return touched;
}

function markNonDefaultsAsTouched(
  initialState: StandalonePostState,
): Record<keyof StandalonePostState, boolean> {
  return {
    type: true,
    title: initialState.title !== "",
    link: initialState.link !== undefined && initialState.link !== "",
    fileId: initialState.fileId !== undefined && initialState.fileId !== "",
    stagedSubreddit: initialState.subreddit !== "",
    subreddit: initialState.subreddit !== "",
    nsfw: true,
    spoilers: true,
    originalContent: true,
    repliesToInbox: true,
    account: initialState.account !== "",
    // Not 100% accurate, but good enough
    day: false,
    hour: initialState.hour !== undefined,
    minute: initialState.minute !== undefined,
    text: initialState.text !== undefined && initialState.text !== "",
    postDeletionEnabled: true,
    postDeletionKarmaThresholdEnabled: true,
    autodeletionIntervalInHours: true,
    autodeletionKarmaThreshold: true,
    addComment: true,
    comment: initialState.comment !== undefined && initialState.comment !== "",
    flairId: initialState.flairId !== undefined,
    existingPostId: false,
  };
}

type CampaignEditorOptions = {
  inheritedState: StandalonePostState;
  timezone: string | undefined;
};

interface CampaignPostEditorState<T extends StandalonePostSchema> {
  formik: ReturnType<typeof useFormik<Yup.InferType<T>>>;
  subreddit: {
    loading: boolean;
    accessError: SubredditAccessError | undefined;
    validationRules: RedditPostValidationRules | undefined;
    linkFlair: LinkFlair[] | "error" | undefined;
    guardrailsOff: boolean;
    displayName: string;
  };
}

export function useCampaignPostEditor<T extends StandalonePostSchema>(
  options: CampaignEditorOptions,
) {
  const { inheritedState, timezone } = options;

  const [validationRules, setValidationRules] = React.useState<
    RedditPostValidationRules | undefined
  >(undefined);
  const [linkFlair, setLinkFlair] = React.useState<
    LinkFlair[] | "error" | undefined
  >();
  const [subredditError, setSubredditError] = React.useState<
    SubredditAccessError | undefined
  >(undefined);
  const [subredditLoading, setSubredditLoading] = React.useState(false);
  const [subredditDisplayName, setSubredditDisplayName] = React.useState("");
  const [guardrailsOff, setGuardrailsOff] = React.useState(false);

  const knownAccounts = useApplicationData().context.reddit.accounts;
  const knownAccountNames = knownAccounts.map((account) => account.username);

  const schema = React.useMemo(
    () =>
      createStandalonePostSchema(
        knownAccountNames,
        timezone,
        validationRules,
        linkFlair === "error" ? undefined : linkFlair,
      ),
    [validationRules, timezone],
  );

  async function revalidateForm() {
    await formik.validateForm();
  }

  React.useEffect(() => {
    revalidateForm();
  }, [validationRules]);

  const formik = useFormik({
    initialValues: inheritedState,
    validationSchema: schema,
    onSubmit: async (values) => {},
    validateOnMount: true,
    enableReinitialize: true,
  });

  async function onContextChange() {
    let account = formik.values.account;
    const subreddit = formik.values.subreddit;
    if (subreddit.trim() === "" || subreddit.trim().length < 3) {
      setGuardrailsOff(false);
      setValidationRules(undefined);
      setLinkFlair(undefined);
      setSubredditDisplayName("");
      return;
    }

    if (knownAccountNames.length < 1) {
      return;
    }

    // If the account is set to a recently disconnected account, set the account string to empty to use
    // another account's credentials to verify post parameters.
    const isAccountConnected = knownAccountNames.find(
      (knownAccount) => knownAccount.toLowerCase() === account.toLowerCase(),
    );
    if (!isAccountConnected) {
      account = "";
    }

    setSubredditLoading(true);

    const subredditRulesCall = getSubredditRules(subreddit, account);
    const subredditFlairCall = getSubredditLinkFlair(account, subreddit);

    const [rulesData, flairData] = await Promise.all([
      subredditRulesCall,
      subredditFlairCall,
    ]);

    const [rulesSuccess, rulesResponse, rulesCode] = rulesData;
    const [flairSuccess, flairResponse, flairCode] = flairData;

    // TODO: Have an option to manually switch off guard rails.

    if (flairSuccess) {
      setLinkFlair(flairResponse.flair);
    } else {
      setLinkFlair("error");
    }

    setSubredditLoading(false);

    if (rulesSuccess) {
      if (rulesResponse.available) {
        setValidationRules(rulesResponse.rules);
        setGuardrailsOff(false);
        setSubredditError(undefined);
        setSubredditDisplayName(rulesResponse.display_name ?? subreddit);
      } else {
        setValidationRules(undefined);
        setGuardrailsOff(
          rulesResponse.code === "reddit_error" ||
            rulesResponse.code === "other",
        );
        setSubredditError(rulesResponse.code);
        setSubredditDisplayName(subreddit);
      }
    } else {
      setValidationRules(undefined);
      if (rulesCode !== 403 && flairCode !== 403) {
        setGuardrailsOff(true);
      }
      setSubredditError(undefined);
      setSubredditDisplayName(subreddit);
    }
  }

  React.useEffect(() => {
    onContextChange();
  }, [formik.values.account, formik.values.subreddit]);

  React.useEffect(() => {
    setSubredditError(undefined);
  }, [formik.values.stagedSubreddit]);

  const state: CampaignPostEditorState<T> = {
    formik,
    subreddit: {
      loading: subredditLoading,
      validationRules,
      accessError: subredditError,
      linkFlair,
      guardrailsOff,
      displayName: subredditDisplayName,
    },
  };

  return state;
}
