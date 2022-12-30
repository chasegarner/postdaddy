type PaginatorState =
  | "uninitialized"
  | "firstLoad"
  | "loaded"
  | "subsequentLoad"
  | "exhausted"
  | "unrecoverable";

interface Props<ResponseType, ErrorType, DataType, CursorType> {
  requestMaker: (
    cursor: CursorType
  ) => Promise<[true, ResponseType] | [false, ErrorType]>;
  dataLoader: (response: ResponseType) => DataType[];
  cursorBuilder: (
    response: ResponseType,
    lastCursor: CursorType
  ) => CursorType | false;
  onError: (error: ErrorType) => boolean;
  onSuccess: (
    data: DataType[],
    lastCursor: CursorType,
    hasNext: boolean
  ) => void;
}

export class Paginator<ResponseType, ErrorType, DataType, CursorType> {
  private pages: DataType[][];
  private currentState: PaginatorState;
  private nextCursor: CursorType;
  private props: Props<ResponseType, ErrorType, DataType, CursorType>;

  constructor(
    props: Props<ResponseType, ErrorType, DataType, CursorType>,
    initialCursor: CursorType
  ) {
    this.reset(initialCursor);
    this.props = props;
  }

  private getData(): DataType[] {
    return this.pages.flat();
  }

  async loadData() {
    if (
      this.currentState === "exhausted" ||
      this.currentState === "unrecoverable"
    ) {
      return;
    }

    const lastState = this.currentState;

    if (this.currentState === "uninitialized") {
      this.currentState = "firstLoad";
    } else {
      this.currentState = "subsequentLoad";
    }

    const [success, responseData] = await this.props.requestMaker(
      this.nextCursor
    );
    const lastCursor = this.nextCursor;

    if (success) {
      const pageData = this.props.dataLoader(responseData);

      if (pageData.length === 0) {
        this.currentState = "exhausted";
      } else {
        this.pages = [...this.pages, pageData];
        const nextCursor = this.props.cursorBuilder(
          responseData,
          this.nextCursor
        );
        if (nextCursor === false) {
          this.currentState = "exhausted";
        } else {
          this.nextCursor = nextCursor;
          this.currentState = "loaded";
        }
      }

      this.props.onSuccess(this.getData(), lastCursor, this.hasNext());
    } else {
      const recoverable = this.props.onError(responseData);

      if (recoverable) {
        this.currentState = lastState;
      } else {
        this.currentState = "unrecoverable";
      }
    }
  }

  updateItem(index: number, data: DataType) {
    const itemPosition = this.findItemPositionForFlattenedIndex(index);

    if (itemPosition !== undefined) {
      const [pageNumber, indexInPage] = itemPosition;
      this.pages[pageNumber]![indexInPage] = data;
    } else {
      // TODO: Report an issue somehow
    }

    return this.getData();
  }

  deleteItem(index: number) {
    const itemPosition = this.findItemPositionForFlattenedIndex(index);

    if (itemPosition !== undefined) {
      const [pageNumber, indexInPage] = itemPosition;
      this.pages[pageNumber]!.splice(indexInPage, 1);
    } else {
      // TODO: Report an issue somehow
    }

    return this.getData();
  }

  private findItemPositionForFlattenedIndex(
    index: number
  ): [pageNumber: number, indexInPage: number] | undefined {
    if (index < 0) {
      throw Error("Negative index for item update");
    }

    let runningItemCount = 0;

    for (let i = 0; i < this.pages.length; ++i) {
      if (this.pages[i]!.length + runningItemCount > index) {
        return [i, index - runningItemCount];
      }
      runningItemCount += this.pages[i]!.length;
    }

    return undefined;
  }

  private hasNext() {
    return (
      this.currentState === "loaded" || this.currentState === "subsequentLoad"
    );
  }

  reset(initialCursor: CursorType) {
    this.pages = [];
    this.currentState = "uninitialized";
    this.nextCursor = initialCursor;
  }
}
