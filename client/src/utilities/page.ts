import { PostData, PostRow } from "../model/posts";
import { runGetRequest } from "../utils";

interface PageGetterProps {
  paginationKeyAccessor: (data: PostData) => string | undefined;
  pageDataAccessor: (data: PostData) => PostRow[];
}

export class PageGetter {
  props: PageGetterProps;
  pages: PostRow[][];
  cursor: string | undefined;
  lastPath: string | undefined;

  constructor(props: PageGetterProps) {
    this.props = props;
    this.pages = [];
    this.cursor = undefined;
    this.lastPath = undefined;
  }

  async makeGetRequest(
    path: string,
    queryArgs: Record<string, string>,
    onSuccess: (hasMore: boolean) => void,
    onFailure: () => void
  ) {
    this.pages = [];
    this.cursor = undefined;
    this.lastPath = undefined;

    const r = await runGetRequest(
      `https://api.${SERVICE_URL}/v1/reddit${path}`,
      queryArgs
    );

    const success = this.getResults(r, onSuccess, onFailure);

    if (success) {
      this.lastPath = path;
    }
  }

  hasNextPage(): boolean {
    return this.cursor !== undefined;
  }

  async makeSubsequentRequest(
    onSuccess: (hasMore: boolean) => void,
    onFailure: () => void
  ) {
    if (this.lastPath === undefined || this.cursor === undefined) {
      throw Error("F");
    }
    const r = await runGetRequest(
      `https://api.${SERVICE_URL}/v1/reddit${this.lastPath}`,
      { cursor: this.cursor }
    );
    this.getResults(r, onSuccess, onFailure);
  }

  getRows(): PostRow[] {
    // TODO: Cache result?
    return this.pages.flat();
  }

  private getResults(
    r: Awaited<ReturnType<typeof runGetRequest>>,
    onSuccess: (hasMore: boolean) => void,
    onFailure: () => void
  ): boolean {
    if (r.status === "no-response" || r.statusCode !== 200) {
      onFailure();
      return false;
    }

    const data = r.body as PostData;
    this.pages.push(this.props.pageDataAccessor(data));
    this.cursor = this.props.paginationKeyAccessor(data);
    onSuccess(this.cursor !== undefined);
    return true;
  }
}
