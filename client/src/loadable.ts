import { runGetRequest } from "./utils";

interface UninitializedLoadable {
  loading: "uninitalized";
}

interface InProgressLoadable {
  loading: "in-progress";
}

interface SuccessfulLoadable<T> {
  loading: "complete";
  result: "success";
  data: T;
}

interface FailedLoadable {
  loading: "complete";
  result: "failure";
  error: string | Error;
}

export type Loadable<T> =
  | UninitializedLoadable
  | InProgressLoadable
  | SuccessfulLoadable<T>
  | FailedLoadable;

export interface LoadableAction<T> {
  type: "load-change";
  updatedLoadable: Loadable<T>;
}

export async function get<T>(
  path: string,
  dispatch: React.Dispatch<LoadableAction<T>>
) {
  dispatch({
    type: "load-change",
    updatedLoadable: { loading: "in-progress" },
  });
  try {
    const r = await runGetRequest(
      `https://api.of-tools-beta.xyz/v1/reddit${path}`
    );
    dispatch({
      type: "load-change",
      updatedLoadable: { loading: "complete", result: "success", data: r.body },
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
    dispatch({
      type: "load-change",
      updatedLoadable: {
        loading: "complete",
        result: "failure",
        error: errorReason,
      },
    });
  }
}

export async function stateSpecificGet<T>(
  path: string,
  queryArgs: Record<string, string>,
  callback: (t: Loadable<T>) => void
) {
  callback({ loading: "in-progress" });
  try {
    const r = await runGetRequest(
      `https://api.of-tools-beta.xyz/v1/reddit${path}`,
      queryArgs
    );
    callback({ loading: "complete", result: "success", data: r.body });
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
    callback({ loading: "complete", result: "failure", error: errorReason });
  }
}
