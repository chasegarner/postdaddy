class SubredditException(Exception):
    pass


class SubredditBanned(SubredditException):
    pass


class SubredditQuarantined(SubredditException):
    pass


class SubredditPrivate(SubredditException):
    pass


class SubredditError(SubredditException):
    pass


class SubredditNoExist(SubredditException):
    pass
