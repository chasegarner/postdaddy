export function getLastSubreddit(): string {
  return localStorage.getItem("inspiration-subreddit") ?? "mildlyinteresting";
}

export function setLastSubreddit(subreddit: string) {
  localStorage.setItem("inspiration-subreddit", subreddit);
}

export function getLastTimePeriod(): string {
  return localStorage.getItem("inspiration-period") ?? "year";
}

export function setLastTimePeriod(period: string) {
  localStorage.setItem("inspiration-period", period);
}
