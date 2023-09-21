export function setPageTitle(pageName: string) {
  document.title = `${pageName} | ${APP_NAME}`;
}

export function resetPageTitle() {
  document.title = `${APP_NAME}`;
}
